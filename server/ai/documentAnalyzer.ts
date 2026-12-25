import type {
  DocumentAiVerdict,
  DocumentAnalysisResult,
  DocumentAnomaly,
  DocumentExtractedField,
} from '../../src/types/domain.ts';
import type { AllowedUploadMime } from '../storage/uploads.ts';
import { getGeminiClient } from './client.ts';

const DOCUMENT_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    detectedDocumentType: {
      type: 'string',
      description: 'Type réel de document identifié visuellement (en français).',
    },
    matchesExpectedType: {
      type: 'boolean',
      description: 'True si le document correspond à la pièce administrative attendue.',
    },
    legibilityScore: {
      type: 'integer',
      description: 'Score de lisibilité visuelle de 0 à 100.',
    },
    completenessScore: {
      type: 'integer',
      description: 'Score de complétude apparente (bords non coupés, cachet/signature présents) de 0 à 100.',
    },
    confidenceLabel: {
      type: 'string',
      enum: ['elevee', 'moyenne', 'faible'],
    },
    recommendedVerdict: {
      type: 'string',
      enum: ['conforme_a_valider', 'a_verifier', 'rejet_suggere'],
      description: 'Recommandation indicative pour l’agent humain uniquement.',
    },
    summary: {
      type: 'string',
      description: 'Synthèse claire et concise en français (2-3 phrases) destinée à l’agent instructeur et au citoyen.',
    },
    extractedFields: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          matchesApplicant: {
            type: 'string',
            enum: ['oui', 'non', 'non_verifiable'],
          },
        },
        required: ['label', 'value', 'matchesApplicant'],
      },
    },
    anomalies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['info', 'attention', 'critique'] },
          message: { type: 'string' },
        },
        required: ['severity', 'message'],
      },
    },
  },
  required: [
    'detectedDocumentType',
    'matchesExpectedType',
    'legibilityScore',
    'completenessScore',
    'confidenceLabel',
    'recommendedVerdict',
    'summary',
    'extractedFields',
    'anomalies',
  ],
};

function clampScore(value: unknown): number {
  const num = Number(value);
  if (Number.isNaN(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export async function analyzeUploadedDocumentWithAi(params: {
  buffer: Buffer;
  mimeType: AllowedUploadMime;
  expectedDocLabel: string;
  procedureTitle: string;
  applicant?: {
    fullName?: string;
    birthDate?: string;
    birthPlace?: string;
    idNumber?: string;
  };
}): Promise<DocumentAnalysisResult> {
  const ai = getGeminiClient();
  const modelUsed = 'gemini-helium';

  const base64 = params.buffer.toString('base64');
  const contentBlock =
    params.mimeType === 'application/pdf'
      ? {
          type: 'document' as const,
          mime_type: 'application/pdf',
          data: base64,
        }
      : {
          type: 'image' as const,
          mime_type: params.mimeType,
          data: base64,
        };

  const applicantContext = params.applicant
    ? [
        params.applicant.fullName ? `Nom déclaré : ${params.applicant.fullName}` : '',
        params.applicant.birthDate ? `Date de naissance déclarée : ${params.applicant.birthDate}` : '',
        params.applicant.birthPlace ? `Lieu de naissance déclaré : ${params.applicant.birthPlace}` : '',
        params.applicant.idNumber ? `N° d'identité déclaré : ${params.applicant.idNumber}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : 'Aucune donnée d’état civil fournie pour recoupement.';

  const promptText = `Analyse ce document téléversé par un citoyen dans le cadre d'une pré-demande administrative de démonstration.

Démarche concernée : ${params.procedureTitle}
Pièce justificative attendue : ${params.expectedDocLabel}

Informations déclarées par le demandeur :
${applicantContext}

Consignes strictes :
1. Identifie visuellement le type réel du document transmis et indique s'il correspond à la pièce attendue.
2. Évalue la lisibilité visuelle (0 à 100) et la complétude apparente (bords non coupés, signatures, cachets, dates lisibles).
3. Extrais les champs clés visibles (nom/prénom, date de naissance, numéro de document, date d'émission/expiration, autorité) et compare-les aux informations déclarées (oui / non / non_verifiable).
4. Signale toute anomalie (flou, document tronqué, discordance de nom/date, pièce expirée, document non pertinent) avec sa sévérité (info, attention, critique).
5. Propose un verdict INDICATIF pour l'agent instructeur humain :
   - "conforme_a_valider" si le document semble correspondre et être lisible
   - "a_verifier" s'il existe un doute, un champ manquant ou une lisibilité moyenne
   - "rejet_suggere" si le document est manifestement erroné, illisible ou critique
6. Ne prétends jamais certifier l'authenticité légale définitive d'un document : toute validation reste obligatoirement humaine.
7. Si l'image est un exemple factice/test ou non administratif, dis-le honnêtement dans le résumé et classe-le en "a_verifier" ou "rejet_suggere".`;

  const interaction = await ai.interactions.create({
    model: modelUsed,
    system_instruction:
      'Tu es un assistant de pré-contrôle documentaire pour administration publique (ADS GOV360). Tu analyses objectivement les pièces justificatives téléversées en français, tu signales les discordances et anomalies sans jamais prendre de décision administrative finale ni certifier une authenticité juridique. Toute validation finale appartient exclusivement à un agent humain habilité.',
    input: [
      contentBlock,
      {
        type: 'text',
        text: promptText,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: DOCUMENT_ANALYSIS_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("L'analyse automatique n'a renvoyé aucun résultat structuré.");
  }

  let parsed: Partial<DocumentAnalysisResult>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Impossible d'interpréter la réponse d'analyse automatique.");
  }

  const validVerdicts: DocumentAiVerdict[] = [
    'conforme_a_valider',
    'a_verifier',
    'rejet_suggere',
  ];
  const recommendedVerdict: DocumentAiVerdict = validVerdicts.includes(
    parsed.recommendedVerdict as DocumentAiVerdict
  )
    ? (parsed.recommendedVerdict as DocumentAiVerdict)
    : 'a_verifier';

  const legibilityScore = clampScore(parsed.legibilityScore);
  const completenessScore = clampScore(parsed.completenessScore);

  const extractedFields: DocumentExtractedField[] = Array.isArray(parsed.extractedFields)
    ? parsed.extractedFields.slice(0, 12).map((f) => ({
        label: String(f?.label || 'Champ').slice(0, 60),
        value: String(f?.value || '—').slice(0, 140),
        matchesApplicant:
          f?.matchesApplicant === 'oui' || f?.matchesApplicant === 'non'
            ? f.matchesApplicant
            : 'non_verifiable',
      }))
    : [];

  const anomalies: DocumentAnomaly[] = Array.isArray(parsed.anomalies)
    ? parsed.anomalies.slice(0, 10).map((a) => ({
        severity:
          a?.severity === 'critique' || a?.severity === 'attention' ? a.severity : 'info',
        message: String(a?.message || '').slice(0, 220),
      }))
    : [];

  // Hard server-side safety guard: never suggest auto-approval when critical anomalies or wrong doc type exist
  const hasCritical = anomalies.some((a) => a.severity === 'critique');
  const finalVerdict: DocumentAiVerdict =
    !parsed.matchesExpectedType || hasCritical
      ? 'rejet_suggere'
      : legibilityScore < 60 || completenessScore < 60
      ? 'a_verifier'
      : recommendedVerdict;

  return {
    analyzedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    modelUsed: 'Moteur IA multimodal (pré-contrôle)',
    detectedDocumentType: String(parsed.detectedDocumentType || 'Non identifié').slice(0, 100),
    matchesExpectedType: Boolean(parsed.matchesExpectedType),
    legibilityScore,
    completenessScore,
    confidenceLabel:
      parsed.confidenceLabel === 'elevee' || parsed.confidenceLabel === 'faible'
        ? parsed.confidenceLabel
        : 'moyenne',
    recommendedVerdict: finalVerdict,
    summary: String(
      parsed.summary ||
        'Analyse préliminaire terminée. Ce document doit faire l’objet d’une vérification humaine.'
    ).slice(0, 500),
    extractedFields,
    anomalies,
  };
}
