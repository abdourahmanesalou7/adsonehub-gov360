import { extractText } from 'unpdf';
import type {
  DocumentAiVerdict,
  DocumentAnalysisResult,
  DocumentAnomaly,
  DocumentExtractedField,
} from '../../src/types/domain.ts';
import type { AllowedUploadMime } from '../storage/uploads.ts';
import {
  createGroqJsonCompletion,
  getGroqModel,
  getGroqVisionModel,
} from './client.ts';

function clampScore(value: unknown): number {
  const num = Number(value);
  if (Number.isNaN(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function buildManualReviewResult(params: {
  reasonSummary: string;
  anomalyMessage: string;
  modelLabel: string;
  detectedType?: string;
}): DocumentAnalysisResult {
  return {
    analyzedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    modelUsed: params.modelLabel,
    detectedDocumentType: params.detectedType || 'Vérification visuelle requise',
    matchesExpectedType: true,
    legibilityScore: 0,
    completenessScore: 0,
    confidenceLabel: 'faible',
    recommendedVerdict: 'a_verifier',
    summary: params.reasonSummary,
    extractedFields: [],
    anomalies: [
      {
        severity: 'attention',
        message: params.anomalyMessage,
      },
    ],
  };
}

async function extractPdfTextSafely(buffer: Buffer): Promise<string> {
  try {
    const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const result = await extractText(uint8, { mergePages: true });
    const text = Array.isArray(result.text) ? result.text.join('\n') : String(result.text || '');
    return text.replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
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
  const textModel = getGroqModel();
  const visionModel = getGroqVisionModel();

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

  const systemPrompt = `Tu es un assistant de pré-contrôle documentaire pour administration publique (ADS GOV360).
Analyse objectivement la pièce justificative transmise en français, signale les discordances et anomalies sans jamais prendre de décision administrative finale ni certifier une authenticité juridique. Toute validation finale appartient exclusivement à un agent habilité.
Retourne UNIQUEMENT un objet JSON valide conforme à cette structure :
{
  "detectedDocumentType": "string",
  "matchesExpectedType": true | false,
  "legibilityScore": 0..100,
  "completenessScore": 0..100,
  "confidenceLabel": "elevee" | "moyenne" | "faible",
  "recommendedVerdict": "conforme_a_valider" | "a_verifier" | "rejet_suggere",
  "summary": "string (2-3 phrases concises en français)",
  "extractedFields": [
    { "label": "string", "value": "string", "matchesApplicant": "oui" | "non" | "non_verifiable" }
  ],
  "anomalies": [
    { "severity": "info" | "attention" | "critique", "message": "string" }
  ]
}`;

  let targetModel = textModel;
  let userContent:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      >;

  if (params.mimeType === 'application/pdf') {
    const extracted = await extractPdfTextSafely(params.buffer);
    if (extracted.length < 20) {
      return buildManualReviewResult({
        modelLabel: `${textModel} (PDF numérisé sans texte extractible)`,
        detectedType: 'PDF image / numérisé',
        reasonSummary:
          "Le PDF a été enregistré de façon sécurisée, mais aucun texte sélectionnable suffisant n'a pu être extrait (document probablement scanné). Un contrôle visuel ou un module OCR est requis avant validation.",
        anomalyMessage:
          'Extraction textuelle PDF insuffisante : pièce orientée vers vérification par l’agent instructeur.',
      });
    }

    const cappedText = extracted.slice(0, 12_000);
    userContent = `Analyse le texte extrait de ce document PDF téléversé par un citoyen.

Démarche concernée : ${params.procedureTitle}
Pièce justificative attendue : ${params.expectedDocLabel}

Informations déclarées par le demandeur :
${applicantContext}

Texte extrait du PDF :
"""
${cappedText}
"""

Consignes strictes :
1. Identifie le type réel du document et indique s'il correspond à la pièce attendue.
2. Évalue la qualité du contenu textuel (legibilityScore 0-100) et la complétude des mentions obligatoires (completenessScore 0-100).
3. Extrais les champs clés visibles et compare-les aux informations déclarées (oui / non / non_verifiable).
4. Signale toute anomalie (discordance de nom/date, mention manquante, pièce expirée, document non pertinent) avec sa sévérité (info, attention, critique).
5. Propose un verdict INDICATIF ("conforme_a_valider", "a_verifier", "rejet_suggere").
6. Ne prétends jamais certifier l'authenticité légale définitive : la validation finale relève de l'agent instructeur.`;
  } else {
    // Image upload: only send binary image if a Groq multimodal vision model is explicitly configured
    if (!visionModel) {
      return buildManualReviewResult({
        modelLabel: `${textModel} (analyse texte uniquement — image stockée)`,
        detectedType: `Image (${params.mimeType})`,
        reasonSummary:
          "L'image a été enregistrée de manière sécurisée et son empreinte SHA-256 a été calculée. Le modèle Groq actif est dédié au texte et n'analyse pas directement les images sans modèle vision dédié (GROQ_VISION_MODEL) : la pièce est prête pour vérification par l'agent instructeur.",
        anomalyMessage:
          'Pré-contrôle visuel automatique non actif sur le modèle texte seul ; contrôle visuel par agent requis.',
      });
    }

    targetModel = visionModel;
    const base64 = params.buffer.toString('base64');
    userContent = [
      {
        type: 'text',
        text: `Analyse visuellement cette pièce justificative téléversée par un citoyen.

Démarche concernée : ${params.procedureTitle}
Pièce justificative attendue : ${params.expectedDocLabel}

Informations déclarées par le demandeur :
${applicantContext}

Consignes strictes : vérifie la correspondance du type de document, la lisibilité visuelle (0-100), la complétude apparente (0-100), extrais les champs clés et compare-les au demandeur, signale toute anomalie et propose un verdict indicatif.`,
      },
      {
        type: 'image_url',
        image_url: { url: `data:${params.mimeType};base64,${base64}` },
      },
    ];
  }

  const { data: parsed, modelUsed } = await createGroqJsonCompletion<
    Partial<DocumentAnalysisResult>
  >({
    model: targetModel,
    systemPrompt,
    userContent,
    temperature: 0.1,
    maxTokens: 1400,
  });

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
    modelUsed: `Groq · ${modelUsed}`,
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
        'Analyse préliminaire terminée. Ce document doit faire l’objet d’une vérification par l’agent instructeur.'
    ).slice(0, 500),
    extractedFields,
    anomalies,
  };
}
