import type {
  ActiveSessionContext,
  AssistantStructuredResponse,
  CitationItem,
  ExecutiveAiBrief,
  GovDocument,
  IntelligenceOverview,
  LanguageCode,
  Procedure,
  ReliabilityStatus,
} from '../../src/types/domain.ts';
import { canReadDocument } from '../auth/rbac.ts';
import { getGeminiClient } from './client.ts';

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

function scoreMatch(queryTokens: string[], haystack: string): number {
  if (queryTokens.length === 0) return 0;
  const norm = normalize(haystack);
  let score = 0;
  for (const token of queryTokens) {
    if (token.length < 3) continue;
    if (norm.includes(token)) {
      score += token.length > 5 ? 3 : 2;
    }
  }
  return score;
}

export function retrieveAuthorizedSources(
  query: string,
  ctx: ActiveSessionContext,
  procedures: Procedure[],
  documents: GovDocument[],
  limit = 6,
): CitationItem[] {
  const tokens = normalize(query)
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const candidates: { score: number; item: CitationItem }[] = [];

  for (const p of procedures) {
    const haystack = [
      p.title,
      p.summary,
      p.ministryName,
      p.tags.join(' '),
      p.requiredDocuments.map((d) => d.label).join(' '),
      p.steps.map((s) => `${s.title} ${s.description}`).join(' '),
    ].join(' ');
    const score = scoreMatch(tokens, haystack);
    if (score > 0 || tokens.length === 0) {
      candidates.push({
        score,
        item: {
          id: p.id,
          uid: p.code,
          title: p.title,
          ministryName: p.ministryName,
          sourceType: 'procedure',
          classification: 'public',
          reliabilityStatus: p.reliabilityStatus,
          lastVerifiedAt: p.lastVerifiedAt,
          excerpt: `${p.summary} Pièces clés : ${p.requiredDocuments.slice(0, 3).map((d) => d.label).join('; ')}. Coût : ${p.costLabel}. Délai : ${p.delayLabel}.`,
        },
      });
    }
  }

  for (const doc of documents) {
    // STRICT ACL CHECK BEFORE ENTERING RAG CONTEXT
    if (!canReadDocument(ctx, doc)) continue;

    const haystack = [
      doc.title,
      doc.summary,
      doc.content,
      doc.ministryName,
      doc.docType,
      doc.uid,
    ].join(' ');
    const score = scoreMatch(tokens, haystack);
    if (score > 0) {
      candidates.push({
        score: score + 0.5,
        item: {
          id: doc.id,
          uid: doc.uid,
          title: doc.title,
          ministryName: doc.ministryName,
          sourceType: 'document',
          classification: doc.classification,
          reliabilityStatus: doc.reliabilityStatus,
          lastVerifiedAt: doc.updatedAt,
          excerpt: `${doc.summary} ${doc.content.slice(0, 260)}`,
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limit).map((c) => c.item);
}

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  fr: 'français',
  ha: 'haoussa (Hausa)',
  dje: 'zarma',
  knc: 'kanouri',
  tzm: 'tamasheq',
};

export async function runGovAssistantRag(params: {
  question: string;
  mode: 'standard' | 'simplified' | 'compare';
  language: LanguageCode;
  ctx: ActiveSessionContext;
  procedures: Procedure[];
  documents: GovDocument[];
  history?: { role: 'user' | 'assistant'; text: string }[];
}): Promise<AssistantStructuredResponse> {
  const { question, mode, language, ctx, procedures, documents, history = [] } = params;

  const citations = retrieveAuthorizedSources(question, ctx, procedures, documents, 6);
  const ai = getGeminiClient();

  const sourceBlock =
    citations.length > 0
      ? citations
          .map(
            (c, idx) =>
              `[SOURCE ${idx + 1}] UID: ${c.uid} | Type: ${c.sourceType} | Classification: ${c.classification} | Statut fiabilité: ${c.reliabilityStatus} | Dernière vérif: ${c.lastVerifiedAt} | Administration: ${c.ministryName}\nTitre: ${c.title}\nExtrait: ${c.excerpt}`
          )
          .join('\n\n')
      : "AUCUNE SOURCE AUTORISÉE NE CORRESPOND PRÉCISÉMENT À LA QUESTION DANS LE CORPUS ACTUEL.";

  const recentHistory = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'}: ${m.text.slice(0, 300)}`)
    .join('\n');

  const modeInstruction =
    mode === 'simplified'
      ? "Mode EXPLICATION SIMPLIFIÉE : emploie des phrases courtes, un vocabulaire très accessible, et une liste claire d'étapes."
      : mode === 'compare'
      ? "Mode COMPARAISON / ANALYSE : structure la réponse en mettant en évidence les points communs, différences, conditions et informations manquantes entre les sources."
      : "Mode STANDARD : réponse structurée, précise, institutionnelle et directement actionnable.";

  const langInstruction =
    language === 'fr'
      ? 'Réponds en français professionnel et clair.'
      : `Réponds principalement en ${LANGUAGE_LABELS[language]} avec des repères administratifs clairs en français si nécessaire, et rappelle dans languageNote que la traduction est indicative et non officielle.`;

  const systemInstruction = `Tu es ADS GOV360 Assistant, le moteur d'orientation administrative et réglementaire conçu par ADS ONEHUB pour la République du Niger.
RÈGLES ABSOLUES ET NON NÉGOCIABLES :
1. Appuie-toi EXCLUSIVEMENT sur les SOURCES AUTORISÉES fournies ci-dessous.
2. N'INVENTE JAMAIS un tarif officiel, un délai garanti, une adresse, un numéro de décret ou une décision administrative qui ne figure pas dans les sources.
3. Si les sources sont absentes ou insuffisantes pour répondre factuellement, choisis reliabilityStatus="unavailable" et oriente clairement l'utilisateur vers l'administration compétente.
4. Si les sources présentes sont marquées "unverified_demo", choisis reliabilityStatus="unverified_demo" (jamais "official_verified") et rappelle de confirmer les modalités exactes auprès du service compétent.
5. Si la source principale est marquée "outdated", choisis reliabilityStatus="outdated" et avertis l'utilisateur qu'elle doit être actualisée.
6. Adopte un ton sobre, précis, institutionnel et bienveillant.
7. ${modeInstruction}
8. ${langInstruction}
9. Retourne uniquement un JSON conforme au schéma fourni.`;

  const userPrompt = `Profil actif : rôle=${ctx.role}, périmètre=${ctx.ministryId === 'all' ? 'transverse' : ctx.ministryId}, habilitation=${ctx.clearanceLabel}.

${recentHistory ? `Contexte récent :\n${recentHistory}\n\n` : ''}SOURCES AUTORISÉES (filtrées selon les permissions de l'utilisateur) :
${sourceBlock}

Question de l'utilisateur :
${question}`;

  const model = 'gemini-helium';

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reliabilityStatus: {
            type: 'string',
            enum: ['official_verified', 'outdated', 'unverified_demo', 'unavailable'],
            description: 'Qualification honnête de la fiabilité de la réponse selon les sources.',
          },
          answer: {
            type: 'string',
            description: 'Réponse structurée et claire, sans inventer de tarifs ou délais.',
          },
          steps: {
            type: 'array',
            items: { type: 'string' },
            description: 'Étapes pratiques ordonnées si applicable.',
          },
          recommendedAdministration: {
            type: 'string',
            description: 'Administration ou service vers lequel orienter l’usager.',
          },
          disclaimer: {
            type: 'string',
            description: 'Rappel de transparence (donnée de démo, vérification nécessaire, etc.).',
          },
          followUpSuggestions: {
            type: 'array',
            items: { type: 'string' },
            description: '2 à 3 questions pertinentes pour poursuivre.',
          },
          languageNote: {
            type: 'string',
            description: 'Note optionnelle si traduction indicative non officielle.',
          },
        },
        required: [
          'reliabilityStatus',
          'answer',
          'steps',
          'recommendedAdministration',
          'disclaimer',
          'followUpSuggestions',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Le moteur IA n'a retourné aucune réponse exploitable.");
  }

  let parsed: {
    reliabilityStatus: ReliabilityStatus;
    answer: string;
    steps: string[];
    recommendedAdministration: string;
    disclaimer: string;
    followUpSuggestions: string[];
    languageNote?: string;
  };

  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Réponse structurée invalide reçue du moteur IA.');
  }

  // Hard server-side safety guard: never let demo corpus claim "official_verified"
  let safeStatus: ReliabilityStatus = parsed.reliabilityStatus;
  if (citations.length === 0) {
    safeStatus = 'unavailable';
  } else if (safeStatus === 'official_verified') {
    safeStatus = citations.some((c) => c.reliabilityStatus === 'outdated')
      ? 'outdated'
      : 'unverified_demo';
  }

  return {
    reliabilityStatus: safeStatus,
    answer: parsed.answer,
    steps: Array.isArray(parsed.steps) ? parsed.steps : [],
    citations,
    recommendedAdministration: parsed.recommendedAdministration || 'Service compétent à confirmer',
    disclaimer:
      parsed.disclaimer ||
      "Réponse générée exclusivement à partir du corpus documentaire autorisé. Confirmez les modalités exactes auprès du service ministériel compétent.",
    followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions.slice(0, 3)
      : [],
    isDemoContext: true,
    modelUsed: model,
    languageNote:
      language !== 'fr'
        ? parsed.languageNote ||
          `Traduction indicative en ${LANGUAGE_LABELS[language]} — non officielle et non validée par un traducteur habilité.`
        : parsed.languageNote,
  };
}

export async function classifyDocumentWithAi(params: {
  title: string;
  excerpt: string;
  categories: { id: string; label: string }[];
}): Promise<{
  suggestedCategoryId: string;
  suggestedDocType: GovDocument['docType'];
  suggestedClassification: GovDocument['classification'];
  suggestedSummary: string;
  rationale: string;
}> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction:
      "Tu assistes les archivistes d'une administration publique pour classer des documents. Propose une catégorie parmi la liste fournie, un type, un niveau de confidentialité prudent (en cas de doute, choisis 'interne' ou 'confidentiel') et un résumé concis en français.",
    input: `Titre : ${params.title}\nExtrait : ${params.excerpt}\nCatégories disponibles : ${params.categories.map((c) => `${c.id} (${c.label})`).join(', ')}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          suggestedCategoryId: { type: 'string' },
          suggestedDocType: {
            type: 'string',
            enum: ['Décret', 'Arrêté', 'Circulaire', 'Guide', 'Rapport', 'Formulaire', 'Note'],
          },
          suggestedClassification: {
            type: 'string',
            enum: ['public', 'interne', 'confidentiel', 'acces_restreint'],
          },
          suggestedSummary: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: [
          'suggestedCategoryId',
          'suggestedDocType',
          'suggestedClassification',
          'suggestedSummary',
          'rationale',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Classification IA indisponible.');
  }
  return JSON.parse(text);
}

export async function generateExecutiveBriefWithAi(params: {
  overview: IntelligenceOverview;
  scopeLabel: string;
}): Promise<ExecutiveAiBrief> {
  const { overview, scopeLabel } = params;
  const ai = getGeminiClient();
  const model = 'gemini-helium';

  const kpiSnapshot = {
    periode: overview.period,
    perimetre: scopeLabel,
    documents: overview.totals.documents,
    documentsPublies: overview.totals.publishedPublic,
    enAttenteValidation: overview.totals.pendingValidation,
    obsoletes: overview.totals.outdatedItems,
    signalementsOuverts: overview.totals.openReports,
    questionsSansReponse: overview.totals.unansweredCount,
    demandesTotal: overview.totals.applicationsTotal,
    demandesApprouvees: overview.totals.applicationsApproved,
    demandesEnCours: overview.totals.applicationsInProgress,
    demandesComplement: overview.totals.applicationsComplement,
    demandesRejetees: overview.totals.applicationsRejected,
    tauxApprobationPct: overview.totals.approvalRatePct,
    recettesEncaisseesXof: overview.totals.totalRevenueXof,
    recettesEnAttenteXof: overview.totals.pendingRevenueXof,
    transactionsConfirmees: overview.totals.paidTransactionsCount,
    piecesAnalysees: overview.totals.documentsAnalyzedCount,
    piecesValidees: overview.totals.documentsValidatedCount,
    delaiMoyenHeures: overview.totals.avgProcessingHours,
    ministeres: overview.byMinistry.map((m) => ({
      sigle: m.acronym,
      nom: m.name,
      docs: m.totalDocs,
      docsPublies: m.publishedDocs,
      couverturePct: m.coveragePct,
      dossiers: m.appsTotal,
      approuves: m.appsApproved,
      recettesXof: m.revenueXof,
    })),
    canauxPaiement: overview.byPaymentMethod.map((p) => ({
      canal: p.label,
      transactions: p.count,
      montantXof: p.amountXof,
    })),
  };

  const interaction = await ai.interactions.create({
    model,
    store: false,
    system_instruction:
      "Tu es un conseiller en pilotage de la transformation publique de haut niveau pour ADS GOV360. Rédige une note exécutive concise, rigoureuse et actionnable en français à partir EXCLUSIVEMENT des chiffres JSON transmis. N'invente AUCUNE statistique ni aucun montant absent du JSON. Retourne uniquement le JSON conforme au schéma.",
    input: `Indicateurs réels consolidés :\n${JSON.stringify(kpiSnapshot, null, 2)}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          executiveSummary: { type: 'string' },
          financialSummary: { type: 'string' },
          keyStrengths: { type: 'array', items: { type: 'string' } },
          operationalBottlenecks: { type: 'array', items: { type: 'string' } },
          actionPriorities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                owner: { type: 'string' },
                horizon: { type: 'string' },
              },
              required: ['title', 'owner', 'horizon'],
            },
          },
        },
        required: [
          'executiveSummary',
          'financialSummary',
          'keyStrengths',
          'operationalBottlenecks',
          'actionPriorities',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Synthèse exécutive IA indisponible.');
  }
  const parsed = JSON.parse(text) as Omit<ExecutiveAiBrief, 'generatedAt' | 'period' | 'modelUsed'>;
  return {
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    period: overview.period,
    modelUsed: model,
    executiveSummary: parsed.executiveSummary,
    financialSummary: parsed.financialSummary,
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.slice(0, 4) : [],
    operationalBottlenecks: Array.isArray(parsed.operationalBottlenecks)
      ? parsed.operationalBottlenecks.slice(0, 4)
      : [],
    actionPriorities: Array.isArray(parsed.actionPriorities)
      ? parsed.actionPriorities.slice(0, 4)
      : [],
  };
}

