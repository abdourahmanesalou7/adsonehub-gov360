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
import { createGroqJsonCompletion, getGroqModel } from './client.ts';
import { searchOfficialMinistrySites } from './ministryWebSearch.ts';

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

/**
 * NOTE EMBEDDINGS :
 * Ce système RAG repose sur une recherche lexicale pondérée normalisée (sans vecteurs externes),
 * avec pré-filtrage ACL strict côté serveur avant tout appel au modèle Groq.
 * Aucun index vectoriel Gemini n'est requis ni utilisé.
 */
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
      p.competentService || '',
      (p.coManagingMinistryNames || []).join(' '),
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
          ministryName: p.competentService
            ? `${p.ministryName} · ${p.competentService}`
            : p.ministryName,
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
      const isPublicDownloadable =
        doc.classification === 'public' && doc.validationStatus === 'publie';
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
          docType: doc.docType,
          sourceReference: doc.sourceReference,
          ...(isPublicDownloadable
            ? {
                downloadable: true,
                downloadUrl: `/api/public/documents/${encodeURIComponent(doc.id)}/download`,
              }
            : {}),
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
  includeWebSearch?: boolean;
}): Promise<AssistantStructuredResponse> {
  const {
    question,
    mode,
    language,
    ctx,
    procedures,
    documents,
    history = [],
    includeWebSearch = true,
  } = params;

  const internalCitations = retrieveAuthorizedSources(question, ctx, procedures, documents, 5);
  const webResult = includeWebSearch
    ? await searchOfficialMinistrySites(question, 4)
    : { citations: [], consulted: [] };

  const citations = [...internalCitations, ...webResult.citations];
  const model = getGroqModel();

  const internalBlock =
    internalCitations.length > 0
      ? internalCitations
          .map(
            (c, idx) =>
              `[SOURCE INTERNE ${idx + 1}] UID: ${c.uid} | Type: ${c.sourceType}${c.docType ? ` (${c.docType})` : ''}${c.sourceReference ? ` | Réf: ${c.sourceReference}` : ''} | Classification: ${c.classification} | PDF public téléchargeable: ${c.downloadable ? 'OUI (disponible ci-dessous)' : 'NON'} | Statut fiabilité: ${c.reliabilityStatus} | Dernière vérif: ${c.lastVerifiedAt} | Administration: ${c.ministryName}\nTitre: ${c.title}\nExtrait: ${c.excerpt}`
          )
          .join('\n\n')
      : "AUCUNE SOURCE INTERNE AUTORISÉE NE CORRESPOND PRÉCISÉMENT.";

  const webBlock =
    webResult.citations.length > 0
      ? webResult.citations
          .map(
            (c, idx) =>
              `[SOURCE WEB OFFICIELLE ${idx + 1}] Domaine: ${c.sourceDomain} | URL: ${c.externalUrl} | Date publication: ${c.publishedDate || c.lastVerifiedAt} | Administration: ${c.ministryName}\nTitre: ${c.title}\nExtrait: ${c.excerpt}`
          )
          .join('\n\n')
      : '';

  const sourceBlock =
    citations.length > 0
      ? [internalBlock, webBlock].filter(Boolean).join('\n\n---\n\n')
      : "AUCUNE SOURCE AUTORISÉE NE CORRESPOND PRÉCISÉMENT À LA QUESTION DANS LE CORPUS ACTUEL NI SUR LES PORTAILS OFFICIELS CONSULTÉS.";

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

  const systemPrompt = `Tu es ADS GOV360 Assistant, le moteur souverain d'orientation administrative, réglementaire et d'information officielle de la République du Niger (conçu par ADS ONEHUB).
RÈGLES ABSOLUES ET NON NÉGOCIABLES :
1. Appuie-toi EXCLUSIVEMENT sur les SOURCES AUTORISÉES (corpus interne habilité + publications en direct des ministères, agences et structures publiques officielles du Niger) fournies ci-dessous.
2. N'INVENTE JAMAIS un tarif officiel, un délai garanti, une adresse, un numéro de décret, une URL ou une décision administrative absente des sources.
3. Si les sources sont absentes ou insuffisantes pour répondre factuellement, choisis reliabilityStatus="unavailable" et oriente clairement l'utilisateur vers le ministère ou la structure publique compétente.
4. Si la réponse s'appuie sur des SOURCES WEB OFFICIELLES vérifiées en direct (ex. interieur.gouv.ne, mfpte.gouv.ne, stat-niger.org, ansi.ne, arcep.ne, fonap.ne, anp.ne…), cite nommément l'institution, son domaine officiel et la date de publication, et indique que les liens directs vers les sources figurent en bas de la réponse.
5. Si les sources présentes sont uniquement des fiches "unverified_demo", choisis reliabilityStatus="unverified_demo" (jamais "official_verified") et rappelle de confirmer les modalités exactes auprès du service compétent.
6. Si la source principale est marquée "outdated", choisis reliabilityStatus="outdated" et avertis l'utilisateur qu'elle doit être actualisée.
7. Si une ou plusieurs sources ont "PDF public téléchargeable: OUI", mentionne explicitement leur référence officielle (${'`'}UID${'`'} / type d'acte) et indique à l'usager que le document officiel est directement consultable et téléchargeable en PDF sous ta réponse.
8. Adopte un ton sobre, clair, hautement professionnel et immédiatement utile pour le citoyen.
9. ${modeInstruction}
10. ${langInstruction}
11. Retourne UNIQUEMENT un objet JSON valide respectant strictement cette structure :
{
  "reliabilityStatus": "official_verified" | "outdated" | "unverified_demo" | "unavailable",
  "answer": "string (réponse structurée en français ou langue demandée, sans inventer d'URL brute)",
  "steps": ["string"],
  "recommendedAdministration": "string",
  "disclaimer": "string",
  "followUpSuggestions": ["string", "string"],
  "languageNote": "string (optionnel)"
}`;

  const userPrompt = `Profil actif : rôle=${ctx.role}, périmètre=${ctx.ministryId === 'all' ? 'transverse' : ctx.ministryId}, habilitation=${ctx.clearanceLabel}.

${recentHistory ? `Contexte récent :\n${recentHistory}\n\n` : ''}SOURCES AUTORISÉES (corpus interne filtré + portails officiels et structures publiques du Niger consultés en direct) :
${sourceBlock}

Question de l'utilisateur :
${question}`;

  const { data: parsed, modelUsed } = await createGroqJsonCompletion<{
    reliabilityStatus: ReliabilityStatus;
    answer: string;
    steps: string[];
    recommendedAdministration: string;
    disclaimer: string;
    followUpSuggestions: string[];
    languageNote?: string;
  }>({
    model,
    systemPrompt,
    userContent: userPrompt,
    temperature: 0.2,
    maxTokens: 1800,
  });

  // Hard server-side safety guard: never let unverified/demo-only corpus claim "official_verified"
  const hasLiveOfficialWeb = webResult.citations.length > 0;
  let safeStatus: ReliabilityStatus = parsed.reliabilityStatus;
  if (citations.length === 0) {
    safeStatus = 'unavailable';
  } else if (safeStatus === 'official_verified') {
    if (citations.some((c) => c.reliabilityStatus === 'outdated') && !hasLiveOfficialWeb) {
      safeStatus = 'outdated';
    } else if (hasLiveOfficialWeb || internalCitations.every((c) => c.reliabilityStatus === 'official_verified')) {
      safeStatus = 'official_verified';
    } else {
      safeStatus = 'unverified_demo';
    }
  }

  return {
    reliabilityStatus: safeStatus,
    answer: String(parsed.answer || 'Aucune réponse structurée disponible.'),
    steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
    citations,
    recommendedAdministration:
      parsed.recommendedAdministration || 'Service ministériel compétent à confirmer',
    disclaimer:
      parsed.disclaimer ||
      (hasLiveOfficialWeb
        ? 'Synthèse générée à partir des publications officielles des ministères du Niger et du corpus autorisé. Consultez les sources directes ci-dessous.'
        : 'Réponse générée exclusivement à partir du corpus documentaire autorisé. Confirmez les modalités exactes auprès du service ministériel compétent.'),
    followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions.map(String).slice(0, 3)
      : [],
    isDemoContext: !hasLiveOfficialWeb,
    modelUsed,
    webSourcesConsulted: webResult.consulted,
    webSearchEnabled: includeWebSearch,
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
  const { data } = await createGroqJsonCompletion<{
    suggestedCategoryId: string;
    suggestedDocType: GovDocument['docType'];
    suggestedClassification: GovDocument['classification'];
    suggestedSummary: string;
    rationale: string;
  }>({
    systemPrompt: `Tu assistes les archivistes d'une administration publique (ADS GOV360) pour classer des documents.
Propose une catégorie parmi la liste fournie, un type, un niveau de confidentialité prudent (en cas de doute, choisis 'interne' ou 'confidentiel') et un résumé concis en français.
Retourne UNIQUEMENT un objet JSON valide avec ces propriétés exactes :
{
  "suggestedCategoryId": "string (id exact issu de la liste fournie)",
  "suggestedDocType": "Décret" | "Arrêté" | "Circulaire" | "Guide" | "Rapport" | "Formulaire" | "Note",
  "suggestedClassification": "public" | "interne" | "confidentiel" | "acces_restreint",
  "suggestedSummary": "string",
  "rationale": "string"
}`,
    userContent: `Titre : ${params.title}\nExtrait : ${params.excerpt}\nCatégories disponibles : ${params.categories.map((c) => `${c.id} (${c.label})`).join(', ')}`,
    temperature: 0.1,
    maxTokens: 700,
  });

  const validTypes: GovDocument['docType'][] = [
    'Décret',
    'Arrêté',
    'Circulaire',
    'Guide',
    'Rapport',
    'Formulaire',
    'Note',
  ];
  const validClasses: GovDocument['classification'][] = [
    'public',
    'interne',
    'confidentiel',
    'acces_restreint',
  ];

  const validCategory = params.categories.some((c) => c.id === data.suggestedCategoryId)
    ? data.suggestedCategoryId
    : params.categories[0]?.id || 'cat-etat-civil';

  return {
    suggestedCategoryId: validCategory,
    suggestedDocType: validTypes.includes(data.suggestedDocType)
      ? data.suggestedDocType
      : 'Note',
    suggestedClassification: validClasses.includes(data.suggestedClassification)
      ? data.suggestedClassification
      : 'interne',
    suggestedSummary: String(data.suggestedSummary || params.title).slice(0, 500),
    rationale: String(data.rationale || 'Classification proposée automatiquement.').slice(0, 400),
  };
}

export async function generateExecutiveBriefWithAi(params: {
  overview: IntelligenceOverview;
  scopeLabel: string;
}): Promise<ExecutiveAiBrief> {
  const { overview, scopeLabel } = params;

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

  const { data: parsed, modelUsed } = await createGroqJsonCompletion<
    Omit<ExecutiveAiBrief, 'generatedAt' | 'period' | 'modelUsed'>
  >({
    systemPrompt: `Tu es un conseiller en pilotage de la transformation publique de haut niveau pour ADS GOV360.
Rédige une note exécutive concise, rigoureuse et actionnable en français à partir EXCLUSIVEMENT des chiffres JSON transmis.
N'invente AUCUNE statistique ni aucun montant absent du JSON.
Retourne UNIQUEMENT un objet JSON valide conforme à cette structure :
{
  "executiveSummary": "string",
  "financialSummary": "string",
  "keyStrengths": ["string"],
  "operationalBottlenecks": ["string"],
  "actionPriorities": [
    { "title": "string", "owner": "string", "horizon": "string" }
  ]
}`,
    userContent: `Indicateurs réels consolidés :\n${JSON.stringify(kpiSnapshot, null, 2)}`,
    temperature: 0.2,
    maxTokens: 1500,
  });

  return {
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    period: overview.period,
    modelUsed,
    executiveSummary: String(parsed.executiveSummary || ''),
    financialSummary: String(parsed.financialSummary || ''),
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.map(String).slice(0, 4) : [],
    operationalBottlenecks: Array.isArray(parsed.operationalBottlenecks)
      ? parsed.operationalBottlenecks.map(String).slice(0, 4)
      : [],
    actionPriorities: Array.isArray(parsed.actionPriorities)
      ? parsed.actionPriorities.slice(0, 4).map((ap) => ({
          title: String(ap?.title || ''),
          owner: String(ap?.owner || ''),
          horizon: String(ap?.horizon || ''),
        }))
      : [],
  };
}
