import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type AllowedUploadMime =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 Mo

const ALLOWED_MIMES: Record<AllowedUploadMime, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'data', 'uploads');

function ensureUploadsDir(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function resolveConfinedPath(storageKey: string): string {
  // Reject any path traversal or unexpected characters
  if (!/^[a-zA-Z0-9_-]+\.(pdf|jpg|png|webp)$/.test(storageKey)) {
    throw new Error('Identifiant de fichier invalide.');
  }
  const resolved = path.resolve(UPLOADS_DIR, storageKey);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Chemin de fichier non autorisé.');
  }
  return resolved;
}

export function detectMagicMime(buf: Buffer): AllowedUploadMime | null {
  if (buf.length < 12) return null;

  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(String(name || 'document')).replace(/[^\w.\-()\sÀ-ÿ]/g, '_').trim();
  return (base || 'document').slice(0, 120);
}

export function storeUploadedDocument(params: {
  base64Data: string;
  declaredMime: string;
  originalName: string;
}): {
  fileId: string;
  storageKey: string;
  mimeType: AllowedUploadMime;
  sizeBytes: number;
  sha256: string;
  originalName: string;
  buffer: Buffer;
} {
  ensureUploadsDir();

  // Strip optional data URL prefix if present
  const cleanBase64 = params.base64Data.includes(',')
    ? params.base64Data.split(',').pop() || ''
    : params.base64Data;

  if (!cleanBase64 || cleanBase64.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4)) {
    throw new Error('Fichier vide ou dépassant la taille maximale autorisée (5 Mo).');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Fichier invalide ou dépassant 5 Mo.');
  }

  const detectedMime = detectMagicMime(buffer);
  if (!detectedMime || !(detectedMime in ALLOWED_MIMES)) {
    throw new Error(
      'Format de fichier non autorisé. Seuls les fichiers PDF, JPG, PNG et WebP valides sont acceptés.'
    );
  }

  // Check declared MIME aligns with real magic bytes (prevents spoofed uploads)
  const normDeclared = String(params.declaredMime || '').toLowerCase();
  const isJpgAlias = normDeclared === 'image/jpg' && detectedMime === 'image/jpeg';
  if (normDeclared && normDeclared !== detectedMime && !isJpgAlias) {
    throw new Error(
      'Incohérence détectée entre l’extension déclarée et le contenu réel du fichier.'
    );
  }

  const fileId = `fil-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const ext = ALLOWED_MIMES[detectedMime];
  const storageKey = `${fileId}${ext}`;
  const dest = resolveConfinedPath(storageKey);

  fs.writeFileSync(dest, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    fileId,
    storageKey,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
    sha256,
    originalName: sanitizeOriginalFilename(params.originalName),
    buffer,
  };
}

export function readStoredFile(storageKey: string): Buffer | null {
  try {
    const filePath = resolveConfinedPath(storageKey);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

export function deleteStoredFile(storageKey?: string): void {
  if (!storageKey) return;
  try {
    const filePath = resolveConfinedPath(storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failures
  }
}
