import crypto from 'crypto';
import type { ActiveSessionContext, AuditEntry, UserRole } from '../../src/types/domain.ts';

// Ephemeral fallback avoids any hardcoded literal secret if env var is unset
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getSigningKey(): Buffer {
  const envKey = process.env.AUTH_TOKEN_SECRET?.trim();
  if (envKey && envKey.length >= 16) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

// =============================================================================
// PASSWORD HASHING (SCRYPT + RANDOM PER-USER SALT + TIMING-SAFE COMPARE)
// =============================================================================

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | undefined): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexKey, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    return 'Le mot de passe doit combiner lettres et chiffres.';
  }
  return null;
}

export function generateTemporaryPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (alphabet: string) => {
    const idx = crypto.randomInt(0, alphabet.length);
    return alphabet[idx];
  };
  const part1 = `${pick(letters)}${pick(letters)}${pick(digits)}${pick(letters)}`;
  const part2 = `${pick(letters)}${pick(digits)}${pick(letters)}${pick(digits)}`;
  const part3 = `${pick(letters)}${pick(letters)}${pick(digits)}${pick(letters)}`;
  return `${part1}-${part2}-${part3}`;
}

// =============================================================================
// SIGNED BEARER TOKENS (HMAC-SHA256, HELD IN MEMORY ON CLIENT)
// =============================================================================

export interface TokenPayload {
  sub: string; // user id
  email: string;
  role: UserRole;
  ministryId: string | 'all';
  userName: string;
  iat: number;
  exp: number;
}

const TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf-8');
}

export function signAuthToken(user: {
  id: string;
  email: string;
  role: UserRole;
  ministryId: string | 'all';
  fullName: string;
}): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    ministryId: user.ministryId,
    userName: user.fullName,
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getSigningKey()).update(body).digest()
  );
  return {
    token: `${body}.${sig}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export function verifyAuthToken(authHeader: string | string[] | undefined): TokenPayload | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || !raw.startsWith('Bearer ')) return null;
  const token = raw.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig) return null;
  try {
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', getSigningKey()).update(body).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body)) as TokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.role || !payload.exp || payload.exp < nowSec) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractClearanceLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    citoyen: 'Accès public',
    redacteur: 'Interne (ministère)',
    validateur: 'Confidentiel (ministère)',
    admin_ministeriel: 'Accès restreint (ministère)',
    decideur: 'Transverse stratégique',
    superadmin: 'Supervision globale',
  };
  return labels[role];
}

export function buildContextFromToken(payload: TokenPayload): ActiveSessionContext {
  return {
    userId: payload.sub,
    userEmail: payload.email,
    userName: payload.userName,
    role: payload.role,
    ministryId:
      payload.role === 'superadmin' || payload.role === 'decideur'
        ? 'all'
        : payload.ministryId,
    clearanceLabel: extractClearanceLabel(payload.role),
    authenticated: true,
    authMethod: 'session_token',
  };
}

export function signUploadPreviewToken(fileId: string, ttlSeconds = 2 * 60 * 60): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${fileId}.${exp}`;
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getSigningKey()).update(`upload:${payload}`).digest()
  );
  return `${exp}.${sig}`;
}

export function verifyUploadPreviewToken(fileId: string, token: string | undefined): boolean {
  if (!fileId || !token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const expStr = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  try {
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', getSigningKey()).update(`upload:${fileId}.${exp}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

// =============================================================================
// CRYPTOGRAPHICALLY SIGNED RECEIPTS & WEBHOOK VERIFICATION
// =============================================================================

export interface ReceiptSignaturePayload {
  receiptNumber: string;
  referenceCode: string;
  amountXof: number;
  currency: string;
  paidAt: string;
  method: string;
}

export function signPaymentReceipt(data: ReceiptSignaturePayload): {
  verificationCode: string;
  signature: string;
} {
  const canonical = [
    data.receiptNumber,
    data.referenceCode,
    String(data.amountXof),
    data.currency,
    data.paidAt,
    data.method,
  ].join('|');

  const signature = crypto
    .createHmac('sha256', getSigningKey())
    .update(canonical)
    .digest('hex');

  const shortHash = crypto
    .createHash('sha256')
    .update(`${canonical}|ADS-GOV360`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  return {
    verificationCode: `VRF-${shortHash.slice(0, 4)}-${shortHash.slice(4, 8)}`,
    signature,
  };
}

export function verifyPaymentReceiptCode(
  data: ReceiptSignaturePayload,
  storedCode: string | undefined,
  providedCode: string
): boolean {
  if (!providedCode) return false;
  const expected = signPaymentReceipt(data);
  const candidate = providedCode.trim().toUpperCase();
  const target = (storedCode || expected.verificationCode).trim().toUpperCase();
  const a = Buffer.from(candidate);
  const b = Buffer.from(target);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined
): { valid: boolean; configured: boolean } {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return { valid: false, configured: false };
  }
  if (!signatureHeader) {
    return { valid: false, configured: true };
  }
  const normalized = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();
  const a = Buffer.from(normalized);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return { valid: false, configured: true };
  }
  return { valid: crypto.timingSafeEqual(a, b), configured: true };
}

// =============================================================================
// TAMPER-EVIDENT AUDIT LOG HASH CHAIN (SHA-256)
// =============================================================================

export function computeAuditHash(
  entry: Omit<AuditEntry, 'entryHash'>,
  prevHash: string
): string {
  const canonical = [
    prevHash,
    entry.id,
    entry.timestamp,
    entry.actorName,
    entry.actorRole,
    entry.ministryId,
    entry.action,
    entry.target,
    entry.classification || '',
    entry.outcome,
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function verifyAuditChain(logs: AuditEntry[]): {
  intact: boolean;
  checkedCount: number;
  brokenEntryId?: string;
} {
  // Logs are stored newest-first; walk chronologically oldest -> newest
  const chronological = [...logs].reverse();
  let checked = 0;
  let expectedPrev = 'GENESIS';
  for (const entry of chronological) {
    if (!entry.entryHash) {
      // Legacy entry written before hash chaining was enabled
      continue;
    }
    const recordedPrev = entry.prevHash || 'GENESIS';
    if (checked > 0 && recordedPrev !== expectedPrev) {
      return { intact: false, checkedCount: checked, brokenEntryId: entry.id };
    }
    const recomputed = computeAuditHash(entry, recordedPrev);
    if (recomputed !== entry.entryHash) {
      return { intact: false, checkedCount: checked, brokenEntryId: entry.id };
    }
    expectedPrev = entry.entryHash;
    checked += 1;
  }
  return { intact: true, checkedCount: checked };
}

// =============================================================================
// SAFE CSV EXPORT (RFC 4180 + FORMULA INJECTION NEUTRALIZATION)
// =============================================================================

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
