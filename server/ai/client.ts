import OpenAI from 'openai';

export type GroqErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'rate_limit'
  | 'model_unavailable'
  | 'timeout'
  | 'network_error'
  | 'invalid_response'
  | 'provider_error';

export class GroqServiceError extends Error {
  readonly code: GroqErrorCode;
  readonly httpStatus: number;

  constructor(code: GroqErrorCode, message: string, httpStatus: number) {
    super(message);
    this.name = 'GroqServiceError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface GroqConfig {
  apiKey: string;
  baseURL: string;
  model: string;
  visionModel: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface GroqProviderStatus {
  provider: 'groq';
  configured: boolean;
  baseURL: string;
  model: string;
  visionModelConfigured: boolean;
  embeddingsMode: 'lexical_acl';
}

const DEFAULT_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_MAX_RETRIES = 2;

let cachedClient: OpenAI | null = null;
let cachedKeySignature = '';

export function getGroqConfig(): GroqConfig {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  const baseURL = (process.env.GROQ_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const model = (process.env.GROQ_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const visionModel = (process.env.GROQ_VISION_MODEL || '').trim();
  const parsedTimeout = Number(process.env.GROQ_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout >= 5_000 && parsedTimeout <= 120_000
      ? Math.round(parsedTimeout)
      : DEFAULT_TIMEOUT_MS;

  return {
    apiKey,
    baseURL: baseURL || DEFAULT_BASE_URL,
    model,
    visionModel,
    timeoutMs,
    maxRetries: DEFAULT_MAX_RETRIES,
  };
}

export function getGroqModel(): string {
  return getGroqConfig().model;
}

export function getGroqVisionModel(): string {
  return getGroqConfig().visionModel;
}

export function getGroqStatus(): GroqProviderStatus {
  const cfg = getGroqConfig();
  return {
    provider: 'groq',
    configured: cfg.apiKey.length > 0,
    baseURL: cfg.baseURL,
    model: cfg.model,
    visionModelConfigured: cfg.visionModel.length > 0,
    embeddingsMode: 'lexical_acl',
  };
}

export function getGroqClient(): OpenAI {
  const cfg = getGroqConfig();
  if (!cfg.apiKey) {
    throw new GroqServiceError(
      'missing_key',
      'Clé GROQ_API_KEY non configurée sur le serveur. Veuillez la renseigner dans les variables d’environnement.',
      503
    );
  }

  const signature = `${cfg.baseURL}|${cfg.apiKey}|${cfg.timeoutMs}|${cfg.maxRetries}`;
  if (!cachedClient || cachedKeySignature !== signature) {
    cachedClient = new OpenAI({
      apiKey: cfg.apiKey,
      baseURL: cfg.baseURL,
      timeout: cfg.timeoutMs,
      maxRetries: cfg.maxRetries,
    });
    cachedKeySignature = signature;
  }

  return cachedClient;
}

export function mapGroqError(err: unknown): GroqServiceError {
  if (err instanceof GroqServiceError) {
    return err;
  }

  const e = err as {
    status?: number;
    code?: string;
    name?: string;
    message?: string;
    cause?: { code?: string };
  };
  const status = typeof e?.status === 'number' ? e.status : undefined;
  const rawMsg = String(e?.message || '').toLowerCase();
  const netCode = String(e?.code || e?.cause?.code || '').toUpperCase();

  if (status === 401 || status === 403 || rawMsg.includes('invalid api key') || rawMsg.includes('authentication')) {
    return new GroqServiceError(
      'invalid_key',
      'Clé API Groq invalide ou non autorisée par le fournisseur.',
      502
    );
  }

  if (status === 429 || rawMsg.includes('rate limit') || rawMsg.includes('quota')) {
    return new GroqServiceError(
      'rate_limit',
      'Quota Groq temporairement dépassé. Veuillez réessayer dans quelques instants.',
      429
    );
  }

  if (
    status === 404 ||
    (status === 400 && (rawMsg.includes('model') || rawMsg.includes('decommissioned')))
  ) {
    return new GroqServiceError(
      'model_unavailable',
      'Le modèle Groq configuré est indisponible ou non pris en charge par ce compte.',
      502
    );
  }

  if (
    e?.name === 'APIConnectionTimeoutError' ||
    netCode === 'ETIMEDOUT' ||
    netCode === 'ABORT_ERR' ||
    rawMsg.includes('timed out') ||
    rawMsg.includes('timeout')
  ) {
    return new GroqServiceError(
      'timeout',
      'Délai d’attente dépassé lors de la communication avec le service Groq.',
      504
    );
  }

  if (
    e?.name === 'APIConnectionError' ||
    netCode === 'ENOTFOUND' ||
    netCode === 'ECONNREFUSED' ||
    netCode === 'ECONNRESET' ||
    rawMsg.includes('fetch failed') ||
    rawMsg.includes('network')
  ) {
    return new GroqServiceError(
      'network_error',
      'Erreur réseau lors de la connexion au fournisseur IA Groq.',
      502
    );
  }

  return new GroqServiceError(
    'provider_error',
    'Le service d’intelligence artificielle Groq est momentanément indisponible.',
    502
  );
}

export function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new GroqServiceError(
      'invalid_response',
      "Le moteur IA Groq n'a retourné aucune réponse exploitable.",
      502
    );
  }

  // Strip optional markdown code fences
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFences) as T;
  } catch {
    // Fallback: extract outermost JSON object boundaries
    const firstBrace = withoutFences.indexOf('{');
    const lastBrace = withoutFences.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const candidate = withoutFences.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // fall through to typed error
      }
    }
    throw new GroqServiceError(
      'invalid_response',
      'Réponse structurée invalide reçue du moteur IA Groq.',
      502
    );
  }
}

export async function createGroqJsonCompletion<T>(params: {
  systemPrompt: string;
  userContent: OpenAI.Chat.ChatCompletionContentPart[] | string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ data: T; modelUsed: string }> {
  const client = getGroqClient();
  const modelUsed = (params.model || getGroqModel()).trim();

  try {
    const completion = await client.chat.completions.create({
      model: modelUsed,
      temperature: params.temperature ?? 0.2,
      max_tokens: params.maxTokens ?? 1800,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userContent },
      ],
    });

    const content = completion.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new GroqServiceError(
        'invalid_response',
        "Le moteur IA Groq n'a retourné aucun contenu exploitable.",
        502
      );
    }

    const data = extractJsonObject<T>(content);
    return { data, modelUsed };
  } catch (err) {
    throw mapGroqError(err);
  }
}
