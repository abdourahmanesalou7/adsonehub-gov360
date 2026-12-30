import type {
  CitationItem,
  ConsultedWebSource,
  MinistryWebPortalInfo,
} from '../../src/types/domain.ts';

interface PortalDefinition extends MinistryWebPortalInfo {
  keywords: string[];
  wpSearchUrl?: (query: string) => string;
  wpLatestUrl?: string;
  htmlUrl?: string;
}

// Curated, TLS-verified official websites of ministries, agencies, and public institutions of the Republic of Niger
const OFFICIAL_PORTALS: PortalDefinition[] = [
  // === Présidence & Ministères ===
  {
    id: 'portal-prn',
    acronym: 'PRN',
    name: 'Présidence de la République du Niger',
    domain: 'www.presidence.ne',
    url: 'https://www.presidence.ne',
    sectors: ['Décrets', 'Ordonnances', 'Communiqués officiels', 'Diplomatie'],
    category: 'presidence',
    mode: 'html',
    keywords: [
      'presidence',
      'president',
      'decret',
      'ordonnance',
      'nomination',
      'conseil',
      'diplomatie',
      'ambassade',
      'cooperation',
      'cnsp',
      'refondation',
      'remaniement',
    ],
    htmlUrl: 'https://www.presidence.ne',
  },
  {
    id: 'portal-mispat',
    acronym: 'MISP',
    name: "Ministère de l'Intérieur, de la Sécurité Publique et de l'Administration du Territoire",
    domain: 'interieur.gouv.ne',
    url: 'https://interieur.gouv.ne',
    sectors: ['Sécurité', 'Identité', 'État civil', 'Passeports', 'Territoire'],
    category: 'ministere',
    mode: 'wp_json',
    keywords: [
      'mispat',
      'misp',
      'interieur',
      'securite',
      'passeport',
      'carte',
      'identite',
      'etat civil',
      'prefet',
      'gouverneur',
      'commune',
      'decentralisation',
      'police',
      'dst',
      'territorial',
      'visa',
      'frontiere',
    ],
    wpSearchUrl: (q) =>
      `https://interieur.gouv.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://interieur.gouv.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-mfpte',
    acronym: 'MFPTE',
    name: "Ministère de la Fonction Publique, du Travail et de l'Emploi",
    domain: 'mfpte.gouv.ne',
    url: 'https://mfpte.gouv.ne',
    sectors: ['Concours', 'Fonction publique', 'Travail', 'Emploi', 'Arrêtés'],
    category: 'ministere',
    mode: 'wp_json',
    keywords: [
      'mfpte',
      'fonction publique',
      'concours',
      'recrutement',
      'agent',
      'fonctionnaire',
      'travail',
      'emploi',
      'salaire',
      'carriere',
      'arrete',
      'liste',
      'candidat',
      'examen',
      'admis',
      'retraite',
      'stage',
    ],
    wpSearchUrl: (q) =>
      `https://mfpte.gouv.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://mfpte.gouv.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-mef',
    acronym: 'MEF',
    name: "Ministère de l'Économie et des Finances",
    domain: 'finances.gouv.ne',
    url: 'https://finances.gouv.ne',
    sectors: ['Finances', 'Budget', 'Fiscalité', 'Impôts', 'Douanes', 'Trésor'],
    category: 'ministere',
    mode: 'html',
    keywords: [
      'mef',
      'finance',
      'finances',
      'economie',
      'budget',
      'impot',
      'fiscal',
      'fiscalite',
      'taxe',
      'nif',
      'dgi',
      'douane',
      'tresor',
      'quitus',
      'tva',
      'dette',
      'marche',
    ],
    htmlUrl: 'https://finances.gouv.ne',
  },
  {
    id: 'portal-mcnti',
    acronym: 'MCNTI',
    name: "Ministère de la Communication et des Nouvelles Technologies de l'Information",
    domain: 'mcnti.gouv.ne',
    url: 'https://mcnti.gouv.ne',
    sectors: ['Communication', 'Numérique', 'Télécoms', 'Actualités officielles'],
    category: 'ministere',
    mode: 'wp_json',
    keywords: [
      'mcnti',
      'communication',
      'media',
      'presse',
      'communique',
      'gouvernement',
      'conseil des ministres',
      'poste',
      'audiovisuel',
    ],
    wpSearchUrl: (q) =>
      `https://mcnti.gouv.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://mcnti.gouv.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },

  // === Agences & Institutions nationales ===
  {
    id: 'portal-ins',
    acronym: 'INS',
    name: 'Institut National de la Statistique du Niger',
    domain: 'www.stat-niger.org',
    url: 'https://www.stat-niger.org',
    sectors: ['Statistiques', 'Inflation IHPC', 'Démographie', 'Enquêtes', 'Recensement'],
    category: 'agence',
    mode: 'wp_json',
    keywords: [
      'ins',
      'stat-niger',
      'statistique',
      'statistiques',
      'ihpc',
      'inflation',
      'prix',
      'recensement',
      'demographie',
      'population',
      'enquete',
      'pib',
      'croissance',
      'indice',
      'donnee',
      'donnees',
      'stat',
      'economique',
      'rgph',
    ],
    wpSearchUrl: (q) =>
      `https://www.stat-niger.org/?rest_route=/wp/v2/posts&search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://www.stat-niger.org/?rest_route=/wp/v2/posts&per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-ansi',
    acronym: 'ANSI',
    name: "Agence Nationale pour la Société de l'Information",
    domain: 'ansi.ne',
    url: 'https://ansi.ne',
    sectors: ['Transformation numérique', 'E-gouvernement', 'Cybersécurité', 'TIC'],
    category: 'agence',
    mode: 'wp_json',
    keywords: [
      'ansi',
      'numerique',
      'digital',
      'e-gov',
      'egov',
      'cybersecurite',
      'cyber',
      'tic',
      'tech',
      'innovation',
      'societe de l information',
      'transformation',
      'startup',
      'smart',
      'cloud',
      'data',
      'informatique',
      'gouvernance numerique',
    ],
    wpSearchUrl: (q) =>
      `https://ansi.ne/?rest_route=/wp/v2/posts&search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://ansi.ne/?rest_route=/wp/v2/posts&per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-arcep',
    acronym: 'ARCEP',
    name: 'Autorité de Régulation des Communications Électroniques et de la Poste',
    domain: 'arcep.ne',
    url: 'https://arcep.ne',
    sectors: ['Télécoms', 'Internet', 'Régulation', 'Fréquences', 'Poste'],
    category: 'agence',
    mode: 'wp_json',
    keywords: [
      'arcep',
      'telecom',
      'telecoms',
      'operateur',
      'internet',
      'fibre',
      'frequence',
      'sim',
      'telephone',
      'regulation',
      'poste',
      'communication electronique',
      'airtel',
      'moov',
      'zamani',
      'niger telecoms',
      'fssp',
    ],
    wpSearchUrl: (q) =>
      `https://arcep.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://arcep.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-centif',
    acronym: 'CENTIF',
    name: 'Cellule Nationale de Traitement des Informations Financières',
    domain: 'centif.ne',
    url: 'https://centif.ne',
    sectors: ['Conformité financière', 'Anti-blanchiment', 'LCB-FT'],
    category: 'agence',
    mode: 'wp_json',
    keywords: [
      'centif',
      'blanchiment',
      'lcb',
      'conformite',
      'financement',
      'terrorisme',
      'declaration soupcon',
      'giaba',
      'renseignement financier',
    ],
    wpSearchUrl: (q) =>
      `https://centif.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://centif.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },
  {
    id: 'portal-anp',
    acronym: 'ANP',
    name: 'Agence Nigérienne de Presse',
    domain: 'anp.ne',
    url: 'https://anp.ne',
    sectors: ['Actualités nationales', 'Dépêches officielles', 'Économie', 'Société'],
    category: 'agence',
    mode: 'wp_json',
    keywords: [
      'anp',
      'actualite',
      'actualites',
      'depeche',
      'nouvelle',
      'nouvelles',
      'evenement',
      'niger',
      'niamey',
      'maradi',
      'zinder',
      'tahoua',
      'agadez',
      'dosso',
      'diffa',
      'tillaberi',
      'aes',
      'sahel',
      'education',
      'sante',
      'energie',
      'agriculture',
      'commerce',
    ],
    wpSearchUrl: (q) =>
      `https://anp.ne/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=5&_fields=id,date,link,title,excerpt`,
    wpLatestUrl:
      'https://anp.ne/wp-json/wp/v2/posts?per_page=6&_fields=id,date,link,title,excerpt',
  },

  // === Services & Établissements publics ===
  {
    id: 'portal-uam',
    acronym: 'UAM',
    name: 'Université Abdou Moumouni de Niamey',
    domain: 'www.uam.edu.ne',
    url: 'https://www.uam.edu.ne',
    sectors: ['Enseignement supérieur', 'Recherche', 'Inscriptions', 'Facultés'],
    category: 'structure',
    mode: 'html',
    keywords: [
      'uam',
      'universite',
      'abdou moumouni',
      'faculte',
      'etudiant',
      'enseignement superieur',
      'master',
      'licence',
      'doctorat',
      'recherche',
      'campus',
      'diplome',
      'inscription',
      'bourse',
    ],
    htmlUrl: 'https://www.uam.edu.ne',
  },
  {
    id: 'portal-nigelec',
    acronym: 'NIGELEC',
    name: "Société Nigérienne d'Électricité",
    domain: 'www.nigelec.ne',
    url: 'https://www.nigelec.ne',
    sectors: ['Électricité', 'Branchement', 'Facturation', 'Énergie'],
    category: 'structure',
    mode: 'html',
    keywords: [
      'nigelec',
      'electricite',
      'courant',
      'energie',
      'compteur',
      'facture',
      'branchement',
      'abonnement',
      'delestage',
      'kilowatt',
      'prepaye',
    ],
    htmlUrl: 'https://www.nigelec.ne',
  },
  {
    id: 'portal-fonap',
    acronym: 'FONAP',
    name: "Fonds d'Appui à la Formation Professionnelle et à l'Apprentissage",
    domain: 'fonap.ne',
    url: 'https://fonap.ne',
    sectors: ['Formation professionnelle', 'Apprentissage', 'Financement', 'Jeunes'],
    category: 'structure',
    mode: 'direct',
    keywords: [
      'fonap',
      'formation professionnelle',
      'apprentissage',
      'artisan',
      'metier',
      'formation continue',
      'financement formation',
      'atelier',
      'jeunes',
      'insertion',
    ],
  },
  {
    id: 'portal-cnss',
    acronym: 'CNSS',
    name: 'Caisse Nationale de Sécurité Sociale',
    domain: 'cnss.ne',
    url: 'https://cnss.ne',
    sectors: ['Sécurité sociale', 'Cotisations', 'Retraites', 'Prestations familiales'],
    category: 'structure',
    mode: 'direct',
    keywords: [
      'cnss',
      'securite sociale',
      'cotisation',
      'cotisations',
      'pension',
      'retraite',
      'allocation',
      'familiale',
      'accident du travail',
      'immatriculation',
      'employeur',
      'salarie',
    ],
  },
];

const ALLOWED_HOSTS = new Set<string>([
  'mfpte.gouv.ne',
  'www.mfpte.gouv.ne',
  'interieur.gouv.ne',
  'www.interieur.gouv.ne',
  'finances.gouv.ne',
  'www.finances.gouv.ne',
  'mcnti.gouv.ne',
  'www.mcnti.gouv.ne',
  'presidence.ne',
  'www.presidence.ne',
  'stat-niger.org',
  'www.stat-niger.org',
  'ansi.ne',
  'www.ansi.ne',
  'arcep.ne',
  'www.arcep.ne',
  'centif.ne',
  'www.centif.ne',
  'anp.ne',
  'www.anp.ne',
  'uam.edu.ne',
  'www.uam.edu.ne',
  'nigelec.ne',
  'www.nigelec.ne',
  'fonap.ne',
  'www.fonap.ne',
  'cnss.ne',
  'www.cnss.ne',
]);

const FETCH_TIMEOUT_MS = 4500;
const MAX_RESPONSE_BYTES = 550 * 1024; // 550 Ko
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 160;

interface CachedEntry {
  expiresAt: number;
  items: RawWebArticle[];
}

interface RawWebArticle {
  portal: PortalDefinition;
  title: string;
  url: string;
  excerpt: string;
  date: string;
}

const cache = new Map<string, CachedEntry>();

export function getOfficialMinistryPortals(): MinistryWebPortalInfo[] {
  return OFFICIAL_PORTALS.map(
    ({ id, acronym, name, domain, url, sectors, category, mode }) => ({
      id,
      acronym,
      name,
      domain,
      url,
      sectors,
      category,
      mode,
    })
  );
}

export function validateOfficialHttpsUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    // Strictly allow only curated official Nigerien institution hosts over HTTPS
    if (!ALLOWED_HOSTS.has(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalize(text: string): string {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#039;': "'",
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&ndash;': '–',
    '&mdash;': '—',
    '&hellip;': '…',
    '&laquo;': '«',
    '&raquo;': '»',
    '&rsquo;': '’',
    '&lsquo;': '‘',
    '&rdquo;': '”',
    '&ldquo;': '“',
    '&eacute;': 'é',
    '&egrave;': 'è',
    '&ecirc;': 'ê',
    '&agrave;': 'à',
    '&acirc;': 'â',
    '&ocirc;': 'ô',
    '&ucirc;': 'û',
    '&ccedil;': 'ç',
    '&Eacute;': 'É',
  };
  return input
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&[a-zA-Z0-9#]+;/g, (ent) => named[ent] ?? ent);
}

function stripHtmlToPlainText(html: string): string {
  const withoutBlocks = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutBlocks)
    .normalize('NFKC') // Converts mathematical bold Unicode letters (e.g. ANSI titles) into readable text
    .replace(/\s+/g, ' ')
    .trim();
}

function isBotChallengePage(html: string): boolean {
  return /one moment,\s*please|checking your browser|just a moment\.\.\.|cf-browser-verification/i.test(
    html.slice(0, 4000)
  );
}

function extractSearchTerms(question: string): string[] {
  const stopWords = new Set([
    'les',
    'des',
    'une',
    'dans',
    'pour',
    'sur',
    'par',
    'avec',
    'sans',
    'plus',
    'que',
    'qui',
    'quoi',
    'quel',
    'quelle',
    'quels',
    'quelles',
    'comment',
    'quand',
    'est',
    'sont',
    'etre',
    'avoir',
    'peut',
    'peux',
    'veux',
    'souhaite',
    'donne',
    'donner',
    'site',
    'sites',
    'officiel',
    'officiels',
    'ministere',
    'ministeres',
    'niger',
    'gouv',
    'derniere',
    'dernieres',
    'dernier',
    'derniers',
    'info',
    'infos',
    'information',
    'informations',
    'service',
    'services',
    'structure',
    'structures',
    'public',
    'publique',
    'publiques',
  ]);
  return normalize(question)
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t))
    .slice(0, 5);
}

function scoreArticle(tokens: string[], article: RawWebArticle): number {
  const normTitle = normalize(article.title);
  const normExcerpt = normalize(article.excerpt);
  let score = 0;
  for (const tok of tokens) {
    if (tok.length < 3) continue;
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordRe = new RegExp(`\\b${escaped}\\b`);
    if (wordRe.test(normTitle)) score += tok.length > 5 ? 6 : 4;
    if (wordRe.test(normExcerpt)) score += tok.length > 5 ? 3 : 2;
  }
  return score;
}

function setCache(key: string, items: RawWebArticle[]): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, items });
}

async function safeFetchText(rawUrl: string): Promise<string> {
  let currentUrl = validateOfficialHttpsUrl(rawUrl);
  if (!currentUrl) {
    throw new Error('URL non autorisée');
  }

  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'ADS-GOV360-Assistant/1.0 (+République du Niger)',
          Accept: 'application/json, text/html;q=0.9',
        },
      });

      // Validate every redirect target against the curated official host allowlist
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Redirection vide');
        const nextUrl = validateOfficialHttpsUrl(new URL(loc, currentUrl).toString());
        if (!nextUrl) throw new Error('Redirection hors domaine officiel refusée');
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const declaredLen = Number(res.headers.get('content-length') || '0');
      if (declaredLen > MAX_RESPONSE_BYTES) {
        throw new Error('Réponse trop volumineuse');
      }

      if (!res.body) {
        const text = await res.text();
        return text.slice(0, MAX_RESPONSE_BYTES);
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_RESPONSE_BYTES) {
            chunks.push(
              value.subarray(0, Math.max(0, MAX_RESPONSE_BYTES - (total - value.byteLength)))
            );
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }
      return Buffer.concat(chunks).toString('utf-8');
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Trop de redirections');
}

interface WpPostJson {
  id?: number;
  date?: string;
  link?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
}

async function fetchWpPortal(
  portal: PortalDefinition,
  searchTerms: string[]
): Promise<RawWebArticle[]> {
  const cleanQuery = searchTerms.slice(0, 3).join(' ');
  const cacheKey = `wp:${portal.id}:${cleanQuery || '__latest__'}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.items;
  }

  const parsePosts = (jsonText: string): RawWebArticle[] => {
    const parsed = JSON.parse(jsonText);
    if (!Array.isArray(parsed)) return [];
    const results: RawWebArticle[] = [];
    for (const p of parsed as WpPostJson[]) {
      const safeUrl = validateOfficialHttpsUrl(p?.link || '');
      if (!safeUrl) continue;
      const title = stripHtmlToPlainText(p?.title?.rendered || '');
      if (!title) continue;
      const excerpt = stripHtmlToPlainText(p?.excerpt?.rendered || '').slice(0, 320);
      const date = String(p?.date || '').slice(0, 10);
      results.push({ portal, title, url: safeUrl, excerpt, date });
    }
    return results;
  };

  let items: RawWebArticle[] = [];
  if (cleanQuery && portal.wpSearchUrl) {
    try {
      const raw = await safeFetchText(portal.wpSearchUrl(cleanQuery));
      items = parsePosts(raw);
    } catch {
      items = [];
    }
  }

  // Fallback to latest official posts when search returned no exact hits
  if (items.length === 0 && portal.wpLatestUrl) {
    const raw = await safeFetchText(portal.wpLatestUrl);
    items = parsePosts(raw);
  }

  setCache(cacheKey, items);
  return items;
}

function extractHtmlArticles(portal: PortalDefinition, html: string): RawWebArticle[] {
  if (isBotChallengePage(html)) return [];
  const results: RawWebArticle[] = [];
  const seenUrls = new Set<string>();

  const anchorRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null && results.length < 18) {
    const rawHref = decodeHtmlEntities(match[1]).trim();
    if (/^(tel:|mailto:|javascript:)/i.test(rawHref)) continue;
    const text = stripHtmlToPlainText(match[2]);
    if (text.length < 24 || text.length > 220) continue;
    if (
      /^(accueil|mentions|contact|connexion|politique|en savoir plus|lire la suite|voir tout|one moment)/i.test(
        text
      )
    ) {
      continue;
    }

    let absUrl: string | null = null;
    try {
      absUrl = validateOfficialHttpsUrl(new URL(rawHref, portal.url).toString());
    } catch {
      absUrl = null;
    }
    if (!absUrl || seenUrls.has(absUrl)) continue;
    seenUrls.add(absUrl);

    const ctxSlice = stripHtmlToPlainText(
      html.slice(
        Math.max(0, match.index - 180),
        Math.min(html.length, match.index + match[0].length + 220)
      )
    );
    const dateMatch = ctxSlice.match(
      /\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]20\d{2}|20\d{2}-\d{2}-\d{2})\b/
    );

    results.push({
      portal,
      title: text.slice(0, 180),
      url: absUrl,
      excerpt:
        ctxSlice.replace(text, '').trim().slice(0, 260) ||
        `Publication officielle sur ${portal.domain}.`,
      date: dateMatch?.[1] || '',
    });
  }

  return results;
}

async function fetchHtmlPortal(portal: PortalDefinition): Promise<RawWebArticle[]> {
  const cacheKey = `html:${portal.id}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.items;
  }
  if (!portal.htmlUrl) return [];
  const html = await safeFetchText(portal.htmlUrl);
  const items = extractHtmlArticles(portal, html);
  setCache(cacheKey, items);
  return items;
}

function isDefinitionOrOverviewQuery(question: string): boolean {
  const norm = normalize(question).trim();
  if (/^(qu\s*est\s*ce\s*que|c\s*est\s*quoi|que\s*fait|definition|role\s+de|mission[s]?\s+de|presentation\s+de|site\s+officiel|a\s+propos\s+de)\b/.test(norm)) {
    return true;
  }
  const words = norm.split(/\s+/).filter((w) => w.length >= 2);
  return words.length <= 2;
}

function selectRelevantPortals(question: string): {
  livePortals: PortalDefinition[];
  directPortals: PortalDefinition[];
  primaryNamedPortal: PortalDefinition | null;
} {
  const norm = normalize(question);
  const scored = OFFICIAL_PORTALS.map((portal) => {
    let score = 0;
    let exactMatch = false;
    const domainToken = portal.domain
      .replace(/^www\./, '')
      .replace(/\.gouv\.ne$/, '')
      .replace(/\.edu\.ne$/, '')
      .replace(/\.org$/, '')
      .replace(/\.ne$/, '');
    if (domainToken.length >= 3 && norm.includes(normalize(domainToken))) {
      score += 22;
      exactMatch = true;
    }
    const acronymNorm = normalize(portal.acronym);
    const acronymWord = new RegExp(`\\b${acronymNorm}\\b`);
    if (acronymWord.test(norm)) {
      score += 20;
      exactMatch = true;
    }
    for (const kw of portal.keywords) {
      const kwNorm = normalize(kw);
      const kwWord = new RegExp(`\\b${kwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (kwWord.test(norm)) {
        score += kw.length > 6 ? 4 : 2;
      }
    }
    return { portal, score, exactMatch };
  });

  scored.sort((a, b) => b.score - a.score);

  const primaryNamedPortal = scored[0]?.exactMatch ? scored[0].portal : null;

  const directPortals = scored
    .filter((s) => s.portal.mode === 'direct' && s.score > 0)
    .slice(0, 1)
    .map((s) => s.portal);

  const liveMatched = scored
    .filter((s) => s.portal.mode !== 'direct' && s.score > 0)
    .slice(0, 2)
    .map((s) => s.portal);

  if (primaryNamedPortal && primaryNamedPortal.mode !== 'direct') {
    return {
      livePortals: [primaryNamedPortal],
      directPortals: [],
      primaryNamedPortal,
    };
  }

  if (liveMatched.length > 0) {
    return { livePortals: liveMatched, directPortals, primaryNamedPortal };
  }

  // Broad general query: consult the 2 freshest live Nigerien portals
  const defaults = ['portal-mfpte', 'portal-anp']
    .map((id) => OFFICIAL_PORTALS.find((p) => p.id === id))
    .filter((p): p is PortalDefinition => Boolean(p));

  return { livePortals: defaults, directPortals, primaryNamedPortal };
}

export async function searchOfficialMinistrySites(
  question: string,
  limit = 2
): Promise<{
  citations: CitationItem[];
  consulted: ConsultedWebSource[];
}> {
  const { livePortals, directPortals, primaryNamedPortal } = selectRelevantPortals(question);
  const searchTerms = extractSearchTerms(question);
  const isOverview = isDefinitionOrOverviewQuery(question);
  const fetchedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

  // Clean guiding link directly to the institution when user asks what an institution is (e.g. "Qu'est-ce que l'INS ?")
  if (primaryNamedPortal && isOverview) {
    const portalCitation: CitationItem = {
      id: `portal-guide-${primaryNamedPortal.id}`,
      uid: primaryNamedPortal.acronym,
      title: `${primaryNamedPortal.name} (${primaryNamedPortal.acronym})`,
      ministryName: primaryNamedPortal.name,
      sourceType: 'web_ministry',
      classification: 'public',
      reliabilityStatus: 'official_verified',
      lastVerifiedAt: fetchedAt.slice(0, 10),
      excerpt: `Portail officiel : ${primaryNamedPortal.sectors.join(', ')}.`,
      externalUrl: primaryNamedPortal.url,
      sourceDomain: primaryNamedPortal.domain,
      isLiveWeb: true,
    };
    const consulted: ConsultedWebSource[] = [
      {
        id: primaryNamedPortal.id,
        acronym: primaryNamedPortal.acronym,
        name: primaryNamedPortal.name,
        domain: primaryNamedPortal.domain,
        url: primaryNamedPortal.url,
        matchedCount: 1,
        status: 'ok',
        fetchedAt,
      },
    ];
    return { citations: [portalCitation], consulted };
  }

  const settled = await Promise.all(
    livePortals.map(async (portal) => {
      try {
        const articles =
          portal.mode === 'wp_json'
            ? await fetchWpPortal(portal, searchTerms)
            : await fetchHtmlPortal(portal);
        return { portal, articles, status: 'ok' as const };
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
          portal,
          articles: [] as RawWebArticle[],
          status: isTimeout ? ('timeout' as const) : ('unavailable' as const),
        };
      }
    })
  );

  const scoredAll: { score: number; rawScore: number; article: RawWebArticle }[] = [];
  for (const entry of settled) {
    for (const article of entry.articles) {
      const s = scoreArticle(searchTerms, article);
      const recencyBonus = article.date && article.date >= '2026-01-01' ? 1.5 : 0;
      scoredAll.push({ score: s + recencyBonus, rawScore: s, article });
    }
  }

  scoredAll.sort((a, b) => b.score - a.score);

  // Only keep articles that genuinely match the question keywords (never dump unrelated news)
  const maxLive = Math.max(0, limit - directPortals.length);
  const selected =
    maxLive > 0
      ? scoredAll.filter((x) => x.rawScore >= 4).slice(0, maxLive)
      : [];

  const countsByPortal = new Map<string, number>();
  for (const { article } of selected) {
    countsByPortal.set(
      article.portal.id,
      (countsByPortal.get(article.portal.id) || 0) + 1
    );
  }

  const liveCitations: CitationItem[] = selected.map(({ article }, idx) => ({
    id: `web-${article.portal.acronym.toLowerCase()}-${idx}-${article.url.length}`,
    uid: `WEB-${article.portal.acronym}`,
    title: article.title,
    ministryName: article.portal.name,
    sourceType: 'web_ministry',
    classification: 'public',
    reliabilityStatus: 'official_verified',
    lastVerifiedAt: article.date || fetchedAt.slice(0, 10),
    publishedDate: article.date || undefined,
    excerpt: article.excerpt,
    externalUrl: article.url,
    sourceDomain: article.portal.domain,
    isLiveWeb: true,
  }));

  // Direct official portal cards for institutions protected by anti-bot challenge (e.g. FONAP, CNSS)
  const directCitations: CitationItem[] = directPortals.map((portal) => ({
    id: `portal-link-${portal.id}`,
    uid: `PORTAIL-${portal.acronym}`,
    title: `${portal.name} (${portal.acronym}) — Portail officiel`,
    ministryName: portal.name,
    sourceType: 'web_ministry',
    classification: 'public',
    reliabilityStatus: 'official_verified',
    lastVerifiedAt: fetchedAt.slice(0, 10),
    excerpt: `Portail officiel : ${portal.sectors.join(', ')}.`,
    externalUrl: portal.url,
    sourceDomain: portal.domain,
    isLiveWeb: true,
  }));

  const citations = [...directCitations, ...liveCitations].slice(0, limit);

  const consulted: ConsultedWebSource[] = [
    ...settled.map(({ portal, status }) => ({
      id: portal.id,
      acronym: portal.acronym,
      name: portal.name,
      domain: portal.domain,
      url: portal.url,
      matchedCount: countsByPortal.get(portal.id) || 0,
      status,
      fetchedAt,
    })),
    ...directPortals.map((portal) => ({
      id: portal.id,
      acronym: portal.acronym,
      name: portal.name,
      domain: portal.domain,
      url: portal.url,
      matchedCount: 1,
      status: 'ok' as const,
      fetchedAt,
    })),
  ];

  return { citations, consulted };
}
