import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PDFDocument } from 'pdf-lib';
import { extractText } from 'unpdf';
import type { GovDocumentOriginalPdf } from '../../src/types/domain.ts';

export const MAX_GOV_DOC_PDF_BYTES = 100 * 1024 * 1024; // 100 Mo
export const MAX_GOV_DOC_PDF_TEXT_PARSE_BYTES = 30 * 1024 * 1024; // 30 Mo max pour extraction texte en mémoire
export const GOV_DOCS_DIR = path.resolve(process.cwd(), 'server', 'data', 'gov_docs');

const STORAGE_KEY_PATTERN = /^govpdf-[0-9]+-[a-f0-9]{12}\.pdf$/;

function ensureGovDocsDir(): void {
  fs.mkdirSync(GOV_DOCS_DIR, { recursive: true });
}

export function isValidGovDocStorageKey(storageKey: string): boolean {
  return typeof storageKey === 'string' && STORAGE_KEY_PATTERN.test(storageKey);
}

function resolveConfinedGovDocPath(storageKey: string): string {
  if (!isValidGovDocStorageKey(storageKey)) {
    throw new Error('Identifiant de fichier PDF officiel invalide.');
  }
  const resolved = path.resolve(GOV_DOCS_DIR, storageKey);
  if (!resolved.startsWith(GOV_DOCS_DIR + path.sep)) {
    throw new Error('Chemin de stockage PDF non autorisé.');
  }
  return resolved;
}

export function sanitizeGovPdfFilename(name: string): string {
  const base = path
    .basename(String(name || 'acte_officiel.pdf'))
    .replace(/[\r\n\0"\\/]/g, '')
    .replace(/[^\w.\-()\sÀ-ÿ]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const truncated = (base || 'acte_officiel.pdf').slice(0, 120);
  return truncated.toLowerCase().endsWith('.pdf') ? truncated : `${truncated}.pdf`;
}

export function buildAsciiDownloadFilename(name: string): string {
  const clean = sanitizeGovPdfFilename(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._()-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean) return 'acte_officiel.pdf';
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
}

function hasPdfMagicHeader(buf: Buffer): boolean {
  return (
    buf.length >= 5 &&
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 && // F
    buf[4] === 0x2d // -
  );
}

function cleanExtractedPdfText(raw: string): string {
  return String(raw || '')
    .replace(/\0/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function storeGovDocumentPdf(params: {
  base64Data: string;
  originalName: string;
}): Promise<{
  originalPdf: GovDocumentOriginalPdf;
  extractedText: string;
}> {
  ensureGovDocsDir();

  const rawBase64 = String(params.base64Data || '');
  const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
  const maxBase64Len = Math.ceil(MAX_GOV_DOC_PDF_BYTES * 1.4);

  if (!cleanBase64 || cleanBase64.length > maxBase64Len) {
    throw new Error('Fichier PDF vide ou dépassant la taille maximale autorisée (100 Mo).');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_GOV_DOC_PDF_BYTES) {
    throw new Error('Fichier PDF invalide ou dépassant la taille maximale autorisée (100 Mo).');
  }

  if (!hasPdfMagicHeader(buffer)) {
    throw new Error(
      'Le fichier fourni n’est pas un document PDF valide (en-tête %PDF- manquant).'
    );
  }

  // Compute integrity metadata and persist original bytes FIRST before any parser runs
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const sizeBytes = buffer.length;
  const fileId = `govpdf-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const storageKey = `${fileId}.pdf`;
  const dest = resolveConfinedGovDocPath(storageKey);

  // Persist original PDF bytes verbatim without any modification
  fs.writeFileSync(dest, buffer);

  const writtenStat = fs.statSync(dest);
  if (writtenStat.size !== sizeBytes || writtenStat.size < 32) {
    fs.unlinkSync(dest);
    throw new Error('Échec de la vérification d’écriture du fichier PDF sur le serveur.');
  }

  const { pageCount, extractedText } =
    sizeBytes <= MAX_GOV_DOC_PDF_TEXT_PARSE_BYTES
      ? await parsePdfMetadataFromBuffer(buffer)
      : { pageCount: estimatePdfPageCountStreaming(dest), extractedText: '' };

  const isScanned = extractedText.length === 0;

  const originalPdf: GovDocumentOriginalPdf = {
    storageKey,
    originalName: sanitizeGovPdfFilename(params.originalName),
    sizeBytes,
    sha256,
    pageCount,
    isScanned,
    uploadedAt: new Date().toISOString(),
  };

  return {
    originalPdf,
    extractedText,
  };
}

async function parsePdfMetadataFromBuffer(
  buffer: Buffer
): Promise<{ pageCount: number; extractedText: string }> {
  // Count pages strictly from an independent copy (never alter or detach the original buffer)
  let pageCount = 1;
  try {
    const parsed = await PDFDocument.load(new Uint8Array(buffer), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    pageCount = Math.max(1, parsed.getPageCount());
  } catch {
    pageCount = 1;
  }

  // Optional best-effort text extraction purely for search/RAG indexing.
  // IMPORTANT: pass an independent Uint8Array COPY because pdf.js/unpdf transfers
  // and detaches unpooled ArrayBuffers (> 8 Ko) to its worker thread.
  let extractedText = '';
  try {
    const res = await extractText(new Uint8Array(buffer), { mergePages: true });
    const rawText = Array.isArray(res?.text) ? res.text.join('\n') : String(res?.text || '');
    const cleaned = cleanExtractedPdfText(rawText);
    const alnumCount = (cleaned.match(/[A-Za-zÀ-ÿ0-9]/g) || []).length;
    if (alnumCount >= 40) {
      extractedText = cleaned.slice(0, 12000);
    }
  } catch {
    extractedText = '';
  }

  return { pageCount, extractedText };
}

function estimatePdfPageCountStreaming(filePath: string): number {
  try {
    const fd = fs.openSync(filePath, 'r');
    const chunkSize = 1024 * 1024;
    const chunk = Buffer.alloc(chunkSize);
    let carry = '';
    let count = 0;
    let position = 0;
    try {
      while (true) {
        const bytesRead = fs.readSync(fd, chunk, 0, chunkSize, position);
        if (bytesRead <= 0) break;
        position += bytesRead;
        const text = carry + chunk.subarray(0, bytesRead).toString('latin1');
        const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
        if (matches) count += matches.length;
        carry = text.slice(-32);
      }
    } finally {
      fs.closeSync(fd);
    }
    return Math.max(1, Math.min(2000, count || 1));
  } catch {
    return 1;
  }
}

export async function storeGovDocumentPdfStream(params: {
  stream: NodeJS.ReadableStream;
  originalName: string;
}): Promise<{
  originalPdf: GovDocumentOriginalPdf;
  extractedText: string;
}> {
  ensureGovDocsDir();

  const fileId = `govpdf-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const storageKey = `${fileId}.pdf`;
  const dest = resolveConfinedGovDocPath(storageKey);
  const hash = crypto.createHash('sha256');
  const writeStream = fs.createWriteStream(dest);

  let totalBytes = 0;
  let headerChecked = false;
  let headerBuf = Buffer.alloc(0);

  try {
    await new Promise<void>((resolve, reject) => {
      let finished = false;
      const fail = (err: Error) => {
        if (finished) return;
        finished = true;
        writeStream.destroy();
        reject(err);
      };

      params.stream.on('data', (rawChunk: Buffer | string) => {
        if (finished) return;
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        totalBytes += chunk.length;
        if (totalBytes > MAX_GOV_DOC_PDF_BYTES) {
          const tooLarge = new Error(
            'Le fichier PDF dépasse la limite autorisée de 100 Mo.'
          ) as Error & { statusCode?: number };
          tooLarge.statusCode = 413;
          fail(tooLarge);
          return;
        }
        if (!headerChecked) {
          headerBuf = Buffer.concat([headerBuf, chunk.subarray(0, 8)]);
          if (headerBuf.length >= 5) {
            if (!hasPdfMagicHeader(headerBuf)) {
              fail(
                new Error(
                  'Le fichier fourni n’est pas un document PDF valide (en-tête %PDF- manquant).'
                )
              );
              return;
            }
            headerChecked = true;
          }
        }
        hash.update(chunk);
        if (!writeStream.write(chunk)) {
          const rs = params.stream as NodeJS.ReadableStream & { pause?: () => void; resume?: () => void };
          rs.pause?.();
          writeStream.once('drain', () => {
            if (!finished) rs.resume?.();
          });
        }
      });

      params.stream.on('end', () => {
        if (finished) return;
        if (totalBytes < 32 || !headerChecked) {
          fail(
            new Error(
              'Fichier PDF vide ou invalide (en-tête %PDF- manquant).'
            )
          );
          return;
        }
        writeStream.end(() => {
          if (!finished) {
            finished = true;
            resolve();
          }
        });
      });

      params.stream.on('error', (err) => fail(err instanceof Error ? err : new Error(String(err))));
      writeStream.on('error', (err) => fail(err instanceof Error ? err : new Error(String(err))));
    });
  } catch (err) {
    try {
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
    } catch {
      // ignore cleanup failures
    }
    throw err;
  }

  const writtenStat = fs.statSync(dest);
  if (writtenStat.size !== totalBytes || writtenStat.size < 32) {
    try {
      fs.unlinkSync(dest);
    } catch {
      // ignore
    }
    throw new Error('Échec de la vérification d’écriture du fichier PDF sur le serveur.');
  }

  const sha256 = hash.digest('hex');
  let pageCount = 1;
  let extractedText = '';

  if (totalBytes <= MAX_GOV_DOC_PDF_TEXT_PARSE_BYTES) {
    const buffer = fs.readFileSync(dest);
    const parsed = await parsePdfMetadataFromBuffer(buffer);
    pageCount = parsed.pageCount;
    extractedText = parsed.extractedText;
  } else {
    pageCount = estimatePdfPageCountStreaming(dest);
  }

  const originalPdf: GovDocumentOriginalPdf = {
    storageKey,
    originalName: sanitizeGovPdfFilename(params.originalName),
    sizeBytes: totalBytes,
    sha256,
    pageCount,
    isScanned: extractedText.length === 0,
    uploadedAt: new Date().toISOString(),
  };

  return {
    originalPdf,
    extractedText,
  };
}

export function getGovDocumentPdfPath(
  storageKey: string
): { filePath: string; sizeBytes: number } | null {
  try {
    const filePath = resolveConfinedGovDocPath(storageKey);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 32) return null;
    const fd = fs.openSync(filePath, 'r');
    const magic = Buffer.alloc(5);
    try {
      fs.readSync(fd, magic, 0, 5, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!hasPdfMagicHeader(magic)) return null;
    return { filePath, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

export function readGovDocumentPdf(storageKey: string): Buffer | null {
  try {
    const filePath = resolveConfinedGovDocPath(storageKey);
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    if (buf.length < 32 || !hasPdfMagicHeader(buf)) {
      return null;
    }
    return buf;
  } catch {
    return null;
  }
}

export function deleteGovDocumentPdf(storageKey?: string): void {
  if (!storageKey) return;
  try {
    const filePath = resolveConfinedGovDocPath(storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failures
  }
}
