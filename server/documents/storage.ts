import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const ISSUED_DIR = path.resolve(process.cwd(), 'server', 'data', 'issued');

const RECEIPT_SIGNING_SECRET =
  process.env.DOCUMENT_SIGNING_SECRET?.trim() ||
  process.env.PAYMENT_WEBHOOK_SECRET?.trim() ||
  process.env.SESSION_SECRET?.trim() ||
  crypto.createHash('sha256').update(`ads-gov360-issued-doc-key:${process.cwd()}`).digest('hex');

function ensureIssuedDir(): void {
  fs.mkdirSync(ISSUED_DIR, { recursive: true });
}

export function resolveIssuedPath(storageKey: string): string {
  if (!/^[a-zA-Z0-9_-]+\.pdf$/.test(storageKey)) {
    throw new Error('Identifiant de document délivré invalide.');
  }
  const resolved = path.resolve(ISSUED_DIR, storageKey);
  if (!resolved.startsWith(ISSUED_DIR + path.sep)) {
    throw new Error('Chemin de document délivré non autorisé.');
  }
  return resolved;
}

export function saveIssuedPdf(params: {
  applicationId: string;
  template: string;
  bytes: Uint8Array;
}): {
  storageKey: string;
  sha256: string;
  sizeBytes: number;
} {
  ensureIssuedDir();
  const safeAppId = params.applicationId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'app';
  const safeTpl = params.template.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const storageKey = `iss-${safeTpl}-${safeAppId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.pdf`;
  const dest = resolveIssuedPath(storageKey);
  const buffer = Buffer.from(params.bytes);
  fs.writeFileSync(dest, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { storageKey, sha256, sizeBytes: buffer.length };
}

export function readIssuedPdf(storageKey: string): Buffer | null {
  try {
    const filePath = resolveIssuedPath(storageKey);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

export function signIssuedDocument(params: {
  documentNumber: string;
  template: string;
  referenceCode: string;
  sha256: string;
  issuedAt: string;
}): { verificationCode: string; signatureHash: string } {
  const payload = [
    params.documentNumber,
    params.template,
    params.referenceCode,
    params.sha256,
    params.issuedAt,
  ].join('|');
  const signatureHash = crypto
    .createHmac('sha256', RECEIPT_SIGNING_SECRET)
    .update(payload)
    .digest('hex');
  const codePart1 = signatureHash.slice(0, 4).toUpperCase();
  const codePart2 = signatureHash.slice(4, 8).toUpperCase();
  return {
    verificationCode: `DOC-${codePart1}-${codePart2}`,
    signatureHash,
  };
}
