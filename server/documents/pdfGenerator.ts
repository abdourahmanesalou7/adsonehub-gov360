import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFPage,
  type PDFFont,
  type PDFImage,
} from 'pdf-lib';
import type { CitizenApplication, GovDocument, IssuedDocumentTemplate } from '../../src/types/domain.ts';

// Safe WinAnsi normalizer so pdf-lib standard fonts never throw encoding errors
function cleanPdfText(input: unknown): string {
  const s = String(input ?? '')
    .replace(/\u202f|\u00a0/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/№/g, 'N°')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  // Strip any character outside Latin-1 / WinAnsi safe range
  return s.replace(/[^\x20-\x7E\xA0-\xFFœŒ€•°«»]/g, '');
}

const MONTHS_FR = [
  'JANVIER',
  'FÉVRIER',
  'MARS',
  'AVRIL',
  'MAI',
  'JUIN',
  'JUILLET',
  'AOÛT',
  'SEPTEMBRE',
  'OCTOBRE',
  'NOVEMBRE',
  'DÉCEMBRE',
];

const MONTHS_FR_LOWER = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const UNITS_FR = [
  '',
  'UN',
  'DEUX',
  'TROIS',
  'QUATRE',
  'CINQ',
  'SIX',
  'SEPT',
  'HUIT',
  'NEUF',
  'DIX',
  'ONZE',
  'DOUZE',
  'TREIZE',
  'QUATORZE',
  'QUINZE',
  'SEIZE',
  'DIX-SEPT',
  'DIX-HUIT',
  'DIX-NEUF',
];

const TENS_FR = [
  '',
  'DIX',
  'VINGT',
  'TRENTE',
  'QUARANTE',
  'CINQUANTE',
  'SOIXANTE',
  'SOIXANTE-DIX',
  'QUATRE-VINGT',
  'QUATRE-VINGT-DIX',
];

function numberToFrenchWords(n: number): string {
  if (n === 0) return 'ZÉRO';
  if (n < 0) return `${n}`;
  if (n < 20) return UNITS_FR[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    if (t === 7 || t === 9) {
      return `${TENS_FR[t - 1]}-${UNITS_FR[10 + u]}`;
    }
    if (u === 0) return t === 8 ? 'QUATRE-VINGTS' : TENS_FR[t];
    if (u === 1 && t !== 8) return `${TENS_FR[t]} ET UN`;
    return `${TENS_FR[t]}-${UNITS_FR[u]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const prefix = h === 1 ? 'CENT' : `${UNITS_FR[h]} CENT`;
    return r === 0 ? prefix : `${prefix} ${numberToFrenchWords(r)}`;
  }
  if (n < 10000) {
    const th = Math.floor(n / 1000);
    const r = n % 1000;
    const prefix = th === 1 ? 'MILLE' : `${numberToFrenchWords(th)} MILLE`;
    return r === 0 ? prefix : `${prefix} ${numberToFrenchWords(r)}`;
  }
  return String(n);
}

function parseDateParts(dateStr: string): { day: string; month: string; year: string; monthIdx: number } {
  const iso = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return {
      year: iso[1],
      month: iso[2],
      day: iso[3],
      monthIdx: Math.max(0, Math.min(11, Number(iso[2]) - 1)),
    };
  }
  const dmy = String(dateStr || '').match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmy) {
    return {
      day: dmy[1],
      month: dmy[2],
      year: dmy[3],
      monthIdx: Math.max(0, Math.min(11, Number(dmy[2]) - 1)),
    };
  }
  const now = new Date();
  return {
    day: String(now.getDate()).padStart(2, '0'),
    month: String(now.getMonth() + 1).padStart(2, '0'),
    year: String(now.getFullYear()),
    monthIdx: now.getMonth(),
  };
}

function formatDateFrench(dateStr: string): string {
  if (!dateStr) return 'Non renseigné';
  const iso = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const m = Math.max(0, Math.min(11, Number(iso[2]) - 1));
    return `${iso[3]} ${MONTHS_FR_LOWER[m]} ${iso[1]}`;
  }
  return cleanPdfText(dateStr);
}

function formatDateSlash(dateStr: string): string {
  if (!dateStr) return '--/--/----';
  const iso = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return cleanPdfText(dateStr);
}

function formatDateWords(dateStr: string): string {
  if (!dateStr) return 'NON RENSEIGNÉE';
  const p = parseDateParts(dateStr);
  const dNum = Number(p.day);
  const yNum = Number(p.year);
  if (!Number.isFinite(dNum) || !Number.isFinite(yNum)) return cleanPdfText(dateStr).toUpperCase();
  const dayWord = dNum === 1 ? 'PREMIER' : numberToFrenchWords(dNum);
  return `${dayWord} ${MONTHS_FR[p.monthIdx]} ${numberToFrenchWords(yNum)}`;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = cleanPdfText(text);
  if (!safe) return [''];
  const words = safe.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  size: number,
  color = rgb(0.05, 0.08, 0.07)
) {
  const safe = cleanPdfText(text);
  const width = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: centerX - width / 2, y, size, font, color });
}

function drawTricolorBar(page: PDFPage, x: number, y: number, width: number, height: number) {
  const third = width / 3;
  page.drawRectangle({ x, y, width: third, height, color: rgb(0.878, 0.353, 0.0) }); // Orange Niger
  page.drawRectangle({ x: x + third, y, width: third, height, color: rgb(0.98, 0.98, 0.98) }); // Blanc
  page.drawRectangle({ x: x + third * 2, y, width: third, height, color: rgb(0.055, 0.541, 0.306) }); // Vert Niger
}

function drawOfficialSeal(
  page: PDFPage,
  cx: number,
  cy: number,
  radius: number,
  topLabel: string,
  centerLabel: string,
  bottomLabel: string,
  fontBold: PDFFont,
  color = rgb(0.07, 0.16, 0.52)
) {
  page.drawCircle({ x: cx, y: cy, size: radius, borderColor: color, borderWidth: 1.6, opacity: 0.78 });
  page.drawCircle({ x: cx, y: cy, size: radius - 4, borderColor: color, borderWidth: 0.7, opacity: 0.7 });
  drawCenteredText(page, topLabel, cx, cy + radius * 0.36, fontBold, 6.2, color);
  page.drawLine({
    start: { x: cx - radius * 0.65, y: cy + radius * 0.18 },
    end: { x: cx + radius * 0.65, y: cy + radius * 0.18 },
    thickness: 0.5,
    color,
    opacity: 0.65,
  });
  drawCenteredText(page, centerLabel, cx, cy - 2.5, fontBold, 6.8, color);
  page.drawLine({
    start: { x: cx - radius * 0.65, y: cy - radius * 0.22 },
    end: { x: cx + radius * 0.65, y: cy - radius * 0.22 },
    thickness: 0.5,
    color,
    opacity: 0.65,
  });
  drawCenteredText(page, bottomLabel, cx, cy - radius * 0.52, fontBold, 5.8, color);
}

function drawFiscalStampBox(
  page: PDFPage,
  x: number,
  y: number,
  amountLabel: string,
  font: PDFFont,
  fontBold: PDFFont
) {
  const w = 78;
  const h = 44;
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    color: rgb(0.95, 0.97, 0.92),
    borderColor: rgb(0.055, 0.541, 0.306),
    borderWidth: 1,
  });
  page.drawRectangle({
    x: x + 2.5,
    y: y + 2.5,
    width: w - 5,
    height: h - 5,
    borderColor: rgb(0.878, 0.353, 0.0),
    borderWidth: 0.6,
  });
  drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', x + w / 2, y + h - 11, fontBold, 5, rgb(0.05, 0.25, 0.15));
  drawCenteredText(page, 'TIMBRE FISCAL', x + w / 2, y + h - 19, font, 5, rgb(0.35, 0.35, 0.35));
  drawCenteredText(page, amountLabel, x + w / 2, y + 10, fontBold, 9.5, rgb(0.04, 0.24, 0.15));
}

function drawVerificationFooter(
  page: PDFPage,
  width: number,
  verificationCode: string,
  referenceCode: string,
  issuedAt: string,
  font: PDFFont,
  fontBold: PDFFont
) {
  const y = 30;
  page.drawLine({
    start: { x: 40, y: y + 16 },
    end: { x: width - 40, y: y + 16 },
    thickness: 0.6,
    color: rgb(0.75, 0.8, 0.77),
  });
  drawTricolorBar(page, 40, y + 12, width - 80, 2.2);
  page.drawText(
    cleanPdfText(`Réf. dossier : ${referenceCode}   ·   Émis numériquement le ${issuedAt} via ADS GOV360`),
    { x: 40, y, size: 7, font, color: rgb(0.35, 0.42, 0.38) }
  );
  const codeText = cleanPdfText(`Code de contrôle : ${verificationCode}`);
  const cw = fontBold.widthOfTextAtSize(codeText, 7.2);
  page.drawText(codeText, {
    x: width - 40 - cw,
    y,
    size: 7.2,
    font: fontBold,
    color: rgb(0.76, 0.29, 0.0),
  });
}

async function tryEmbedEmblem(pdfDoc: PDFDocument): Promise<PDFImage | null> {
  try {
    const emblemPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'image_6f3b22af.png');
    if (fs.existsSync(emblemPath)) {
      const bytes = fs.readFileSync(emblemPath);
      return await pdfDoc.embedPng(bytes);
    }
  } catch {
    // ignore missing emblem gracefully
  }
  return null;
}

function splitFullName(fullName: string): { firstNames: string; lastName: string } {
  const parts = cleanPdfText(fullName).split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstNames: parts[0] || 'Non renseigné', lastName: '' };
  return {
    firstNames: parts.slice(0, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
}

function formatTribunalLabel(val: unknown): string {
  const map: Record<string, string> = {
    tgi_niamey: 'Tribunal de Grande Instance Hors Classe de Niamey',
    tgi_maradi: 'Tribunal de Grande Instance de Maradi',
    tgi_zinder: 'Tribunal de Grande Instance de Zinder',
    tgi_tahoua: 'Tribunal de Grande Instance de Tahoua',
    tgi_dosso: 'Tribunal de Grande Instance de Dosso',
    tgi_agadez: "Tribunal de Grande Instance d'Agadez",
    service_central: 'Service Central du Casier Judiciaire (Niamey)',
  };
  const key = String(val || '');
  return map[key] || (key ? cleanPdfText(key) : 'Tribunal de Grande Instance Hors Classe de Niamey');
}

function formatMaritalLabel(val: unknown): string {
  const map: Record<string, string> = {
    celibataire: 'Célibataire',
    marie: 'Marié(e)',
    veuf: 'Veuf / Veuve',
    divorce: 'Divorcé(e)',
  };
  const key = String(val || '');
  return map[key] || 'Célibataire';
}

function formatFondementClause(val: unknown): { article: string; description: string } {
  const map: Record<string, { article: string; description: string }> = {
    filiation: {
      article: '8',
      description:
        "comme étant né(e) au Niger d'un ascendant direct au 1er degré qui y est lui-même né",
    },
    naissance: {
      article: '11',
      description: 'en raison de sa naissance et de sa filiation sur le territoire de la République du Niger',
    },
    mariage: {
      article: '14',
      description: 'par acquisition résultant du mariage conformément au Code de la Nationalité',
    },
    naturalisation: {
      article: '22',
      description: 'par décret de naturalisation régulièrement publié au Journal Officiel',
    },
    duplicata: {
      article: '8',
      description: "en confirmation du certificat antérieur figurant aux minutes du Greffe",
    },
  };
  return map[String(val || 'filiation')] || map.filiation;
}

function parseParentsFromFiliation(raw: unknown): { father: string; mother: string } {
  const text = cleanPdfText(raw);
  if (!text) return { father: 'Non renseigné', mother: 'Non renseignée' };
  const fatherMatch = text.match(/p[èe]re\s*[:\-]\s*([^/;]+)/i);
  const motherMatch = text.match(/m[èe]re\s*[:\-]\s*([^/;]+)/i);
  if (fatherMatch || motherMatch) {
    return {
      father: cleanPdfText(fatherMatch?.[1] || 'Non renseigné'),
      mother: cleanPdfText(motherMatch?.[1] || 'Non renseignée'),
    };
  }
  const split = text.split(/[\/;]/).map((s) => s.trim()).filter(Boolean);
  return {
    father: split[0] || text,
    mother: split[1] || 'Non renseignée',
  };
}

async function tryEmbedDataUrlImage(pdfDoc: PDFDocument, dataUrl?: string): Promise<PDFImage | null> {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  try {
    const m = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return null;
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length === 0 || bytes.length > 500 * 1024) return null;
    if (m[1] === 'png') return await pdfDoc.embedPng(bytes);
    return await pdfDoc.embedJpg(bytes);
  } catch {
    return null;
  }
}

function drawOrnamentalGuillocheBorder(
  page: PDFPage,
  width: number,
  height: number
) {
  const goldDark = rgb(0.56, 0.45, 0.21);
  const goldMid = rgb(0.68, 0.56, 0.28);
  const oliveSoft = rgb(0.46, 0.44, 0.26);
  const creamBg = rgb(0.988, 0.98, 0.945);

  // Subtle parchment canvas
  page.drawRectangle({ x: 0, y: 0, width, height, color: creamBg });

  // Outer fine rule
  page.drawRectangle({
    x: 16,
    y: 16,
    width: width - 32,
    height: height - 32,
    borderColor: goldDark,
    borderWidth: 1.5,
  });
  page.drawRectangle({
    x: 19,
    y: 19,
    width: width - 38,
    height: height - 38,
    borderColor: goldMid,
    borderWidth: 0.7,
  });

  // Procedural diamond-and-scroll ribbon inside band [23..43]
  const drawHorizontalBand = (yCenter: number) => {
    const step = 18;
    for (let x = 44; x <= width - 54; x += step) {
      page.drawCircle({
        x: x + step / 2,
        y: yCenter,
        size: 6.2,
        borderColor: oliveSoft,
        borderWidth: 0.85,
        opacity: 0.75,
      });
      page.drawCircle({
        x: x + step / 2,
        y: yCenter,
        size: 2.3,
        color: goldMid,
        opacity: 0.55,
      });
      page.drawLine({
        start: { x: x + 2, y: yCenter - 5.5 },
        end: { x: x + step / 2, y: yCenter + 5.5 },
        thickness: 0.45,
        color: goldDark,
        opacity: 0.55,
      });
      page.drawLine({
        start: { x: x + step / 2, y: yCenter + 5.5 },
        end: { x: x + step - 2, y: yCenter - 5.5 },
        thickness: 0.45,
        color: goldDark,
        opacity: 0.55,
      });
    }
  };
  const drawVerticalBand = (xCenter: number) => {
    const step = 18;
    for (let y = 44; y <= height - 54; y += step) {
      page.drawCircle({
        x: xCenter,
        y: y + step / 2,
        size: 6.2,
        borderColor: oliveSoft,
        borderWidth: 0.85,
        opacity: 0.75,
      });
      page.drawCircle({
        x: xCenter,
        y: y + step / 2,
        size: 2.3,
        color: goldMid,
        opacity: 0.55,
      });
      page.drawLine({
        start: { x: xCenter - 5.5, y: y + 2 },
        end: { x: xCenter + 5.5, y: y + step / 2 },
        thickness: 0.45,
        color: goldDark,
        opacity: 0.55,
      });
      page.drawLine({
        start: { x: xCenter + 5.5, y: y + step / 2 },
        end: { x: xCenter - 5.5, y: y + step - 2 },
        thickness: 0.45,
        color: goldDark,
        opacity: 0.55,
      });
    }
  };

  drawHorizontalBand(32);
  drawHorizontalBand(height - 32);
  drawVerticalBand(32);
  drawVerticalBand(width - 32);

  // Corner rosette squares
  const rosettes: [number, number][] = [
    [32, 32],
    [width - 32, 32],
    [32, height - 32],
    [width - 32, height - 32],
  ];
  for (const [cx, cy] of rosettes) {
    page.drawRectangle({
      x: cx - 10,
      y: cy - 10,
      width: 20,
      height: 20,
      color: creamBg,
      borderColor: goldDark,
      borderWidth: 1.1,
    });
    page.drawCircle({
      x: cx,
      y: cy,
      size: 6.5,
      borderColor: oliveSoft,
      borderWidth: 0.9,
    });
    page.drawCircle({
      x: cx,
      y: cy,
      size: 2.6,
      color: goldDark,
    });
  }

  // Inner double frame
  page.drawRectangle({
    x: 45,
    y: 45,
    width: width - 90,
    height: height - 90,
    borderColor: goldMid,
    borderWidth: 0.7,
  });
  page.drawRectangle({
    x: 49,
    y: 49,
    width: width - 98,
    height: height - 98,
    borderColor: goldDark,
    borderWidth: 1.6,
  });
}

function drawSignatureFlourish(
  page: PDFPage,
  cx: number,
  cy: number,
  inkColor = rgb(0.08, 0.16, 0.48)
) {
  // Subtle sovereign ink signature flourish used only when no uploaded signature image is configured yet
  const pts: [number, number][] = [
    [-34, -4],
    [-22, 12],
    [-10, -6],
    [0, 14],
    [12, -2],
    [24, 9],
    [36, 2],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    page.drawLine({
      start: { x: cx + pts[i][0], y: cy + pts[i][1] },
      end: { x: cx + pts[i + 1][0], y: cy + pts[i + 1][1] },
      thickness: i === 2 ? 1.5 : 1.05,
      color: inkColor,
      opacity: 0.78,
    });
  }
  page.drawLine({
    start: { x: cx - 30, y: cy - 8 },
    end: { x: cx + 38, y: cy - 5 },
    thickness: 0.75,
    color: inkColor,
    opacity: 0.55,
  });
}

function formatBacSeriesFullLabel(rawSerie: string): string {
  const code = cleanPdfText(rawSerie).toUpperCase();
  const map: Record<string, string> = {
    A4: 'A4 (LETTRES ET PHILOSOPHIE)',
    A8: 'A8 (LETTRES ET LANGUES)',
    C: 'C (MATHÉMATIQUES ET PHYSIQUE)',
    D: 'D (MATHÉMATIQUES ET SCIENCES DE LA VIE ET DE LA TERRE)',
    E: 'E (MATHÉMATIQUES ET TECHNIQUE)',
    G1: 'G1 (SECRÉTARIAT / TECHNIQUES ADMINISTRATIVES)',
    G2: 'G2 (COMPTABILITÉ / GESTION)',
    G3: 'G3 (COMMERCE)',
    F1: 'F1 (CONSTRUCTION MÉCANIQUE)',
    F2: 'F2 (ÉLECTRONIQUE)',
    F3: 'F3 (ÉLECTROTECHNIQUE)',
    F4: 'F4 (GÉNIE CIVIL)',
  };
  return map[code] || code;
}

function drawMinisterBadgeInline(
  page: PDFPage,
  x: number,
  y: number,
  widthBox: number,
  ministerTitle: string | undefined,
  ministerName: string | undefined,
  sigImage: PDFImage | null,
  fontBold: PDFFont,
  fontItalic: PDFFont,
  font: PDFFont
) {
  if (!ministerName) return;
  const cx = x + widthBox / 2;
  drawCenteredText(
    page,
    cleanPdfText(ministerTitle || 'Le Ministre').slice(0, 48),
    cx,
    y + 38,
    fontBold,
    7.8,
    rgb(0.05, 0.2, 0.12)
  );
  if (sigImage) {
    const dims = sigImage.scaleToFit(96, 30);
    page.drawImage(sigImage, {
      x: cx - dims.width / 2,
      y: y + 4,
      width: dims.width,
      height: dims.height,
    });
  } else {
    drawSignatureFlourish(page, cx, y + 18, rgb(0.06, 0.16, 0.48));
  }
  drawCenteredText(
    page,
    cleanPdfText(ministerName),
    cx,
    y - 8,
    fontBold,
    8.5,
    rgb(0.42, 0.16, 0.1)
  );
  drawCenteredText(page, 'Signature numérique certifiée', cx, y - 18, font, 6.4, rgb(0.32, 0.4, 0.36));
}

export interface GenerateOfficialPdfParams {
  application: CitizenApplication;
  template: IssuedDocumentTemplate;
  documentNumber: string;
  verificationCode: string;
  issuedAt: string;
  issuedByName: string;
  signatory?: {
    ministerName?: string;
    ministerTitle?: string;
    ministerSignatureDataUrl?: string;
    ministerSignedAt?: string;
    directorName?: string;
    directorTitle?: string;
    directorSignatureDataUrl?: string;
    prosecutorName?: string;
    prosecutorTitle?: string;
    prosecutorSignatureDataUrl?: string;
  };
}

export async function generateOfficialDocumentPdf(
  params: GenerateOfficialPdfParams
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  // Authentic Niger Baccalauréat Diploma is A4 LANDSCAPE; other official documents are A4 PORTRAIT
  const isBacLandscape = params.template === 'attestation_bac';
  const page = pdfDoc.addPage(isBacLandscape ? [841.89, 595.28] : [595.28, 841.89]);
  const { width, height } = page.getSize();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const emblem = await tryEmbedEmblem(pdfDoc);
  const ministerSigImg = await tryEmbedDataUrlImage(pdfDoc, params.signatory?.ministerSignatureDataUrl);
  const directorSigImg = await tryEmbedDataUrlImage(pdfDoc, params.signatory?.directorSignatureDataUrl);
  const prosecutorSigImg = await tryEmbedDataUrlImage(pdfDoc, params.signatory?.prosecutorSignatureDataUrl);

  const app = params.application;
  const c = app.criteriaAnswers || {};

  pdfDoc.setTitle(`${params.template} - ${app.referenceCode}`);
  pdfDoc.setAuthor('ADS GOV360 — République du Niger');
  pdfDoc.setCreator('ADS GOV360 / ADS ONEHUB');

  // Subtle background border
  if (params.template === 'acte_naissance') {
    // -------------------------------------------------------------------------
    // TEMPLATE 1 : EXTRAIT D'ACTE DE NAISSANCE (Volet 3)
    // -------------------------------------------------------------------------
    const centre = cleanPdfText(c.centreEtatCivil || 'COMMUNE NIAMEY II — CENTRE PRINCIPAL');
    const regNo = cleanPdfText(c.numeroRegistre || params.documentNumber);
    const name = splitFullName(app.applicant.fullName);
    const dob = parseDateParts(app.applicant.birthDate);
    const issuedParts = formatDateFrench(params.issuedAt.slice(0, 10));
    const qualite = cleanPdfText(c.qualiteDemandeur || 'Titulaire de l’acte');

    // Header
    page.drawText('Volet 3', { x: width - 108, y: height - 52, size: 10, font: fontBold, color: rgb(0.12, 0.15, 0.14) });
    page.drawText('(à remettre au Déclarant)', { x: width - 140, y: height - 65, size: 8.5, font, color: rgb(0.3, 0.35, 0.33) });

    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', 180, height - 52, fontBold, 11.5);
    drawCenteredText(page, '------------------------', 180, height - 63, font, 8, rgb(0.45, 0.45, 0.45));
    drawCenteredText(page, 'COMMUNAUTÉ URBAINE DE NIAMEY', 180, height - 75, fontBold, 9.5);
    drawCenteredText(page, centre.toUpperCase().slice(0, 48), 180, height - 90, fontBold, 9);
    drawCenteredText(page, 'CENTRE PRINCIPAL D’ÉTAT CIVIL', 180, height - 104, font, 8.5, rgb(0.25, 0.3, 0.28));

    if (emblem) {
      page.drawImage(emblem, { x: width - 118, y: height - 122, width: 62, height: 42, opacity: 0.92 });
    }

    drawTricolorBar(page, 46, height - 134, width - 92, 3);

    const titleText = `EXTRAIT D'ACTE DE NAISSANCE N° / ${regNo} /`;
    drawCenteredText(page, titleText, width / 2, height - 168, fontBold, 14.5, rgb(0.04, 0.16, 0.11));
    page.drawLine({
      start: { x: 90, y: height - 174 },
      end: { x: width - 90, y: height - 174 },
      thickness: 0.9,
      color: rgb(0.15, 0.2, 0.18),
    });

    // Numbered rows 1–13
    const startY = height - 208;
    const rowStep = 23;
    const colLabelX = 56;
    const colValueX = 278;

    const rows: [string, string][] = [
      ['1.  Prénoms de l’Enfant :', (name.firstNames || app.applicant.fullName).toUpperCase()],
      ['2.  Sexe :', cleanPdfText(c.sexe || 'NON PRÉCISÉ').toUpperCase()],
      ['3.  Date de naissance :', `Jour /${dob.day}/    Mois /${dob.month}/    Année /${dob.year}/`],
      ['     Date de naissance (en lettres) :', formatDateWords(app.applicant.birthDate)],
      ['4.  Heure de naissance :', cleanPdfText(c.heureNaissance || 'NON RENSEIGNÉE')],
      ['5.  Lieu de naissance :', cleanPdfText(app.applicant.birthPlace || 'NIAMEY').toUpperCase()],
      ['6.  Nom de famille :', (name.lastName || '—').toUpperCase()],
      ['7.  Prénoms et Nom du Père :', cleanPdfText(c.nomPere || 'CONFORME AU REGISTRE').toUpperCase()],
      ['8.  Nationalité déclarée du Père :', cleanPdfText(c.nationalitePere || 'NIGÉRIENNE').toUpperCase()],
      ['9.  Profession du Père :', cleanPdfText(c.professionPere || 'NON RENSEIGNÉE').toUpperCase()],
      ['10. Prénoms et Nom de la Mère :', cleanPdfText(c.nomMere || 'CONFORME AU REGISTRE').toUpperCase()],
      ['11. Nationalité déclarée de la Mère :', cleanPdfText(c.nationaliteMere || 'NIGÉRIENNE').toUpperCase()],
      ['12. Profession de la Mère :', cleanPdfText(c.professionMere || 'NON RENSEIGNÉE').toUpperCase()],
      ['13. Domicile des parents :', cleanPdfText(app.applicant.address || 'NIAMEY').toUpperCase()],
    ];

    let y = startY;
    rows.forEach(([label, val], i) => {
      if (i % 2 === 0) {
        page.drawRectangle({
          x: 48,
          y: y - 5,
          width: width - 96,
          height: rowStep,
          color: rgb(0.975, 0.985, 0.978),
        });
      }
      page.drawText(cleanPdfText(label), { x: colLabelX, y, size: 9.2, font, color: rgb(0.18, 0.22, 0.2) });
      page.drawText(cleanPdfText(val).slice(0, 52), { x: colValueX, y, size: 9.5, font: fontBold, color: rgb(0.04, 0.08, 0.06) });
      y -= rowStep;
    });

    // Section LE DÉCLARANT
    y -= 10;
    drawCenteredText(page, 'LE DÉCLARANT', width / 2, y, fontBold, 11, rgb(0.04, 0.16, 0.11));
    y -= 24;

    const declarantRows: [string, string][] = [
      ['14. Prénoms et Nom :', cleanPdfText(c.declarantNom || app.applicant.fullName).toUpperCase()],
      ['15. Qualité du demandeur :', qualite.toUpperCase()],
      ['16. Adresse :', cleanPdfText(app.applicant.address || 'NIAMEY').toUpperCase()],
      ['17. Date d’établissement :', `Jour /${parseDateParts(params.issuedAt).day}/    Mois /${parseDateParts(params.issuedAt).month}/    Année /${parseDateParts(params.issuedAt).year}/`],
    ];
    for (const [label, val] of declarantRows) {
      page.drawText(cleanPdfText(label), { x: colLabelX, y, size: 9.2, font, color: rgb(0.18, 0.22, 0.2) });
      page.drawText(cleanPdfText(val).slice(0, 52), { x: colValueX, y, size: 9.5, font: fontBold, color: rgb(0.04, 0.08, 0.06) });
      y -= 21;
    }

    // Officier d'état civil
    y -= 12;
    drawCenteredText(page, "L'OFFICIER D'ÉTAT CIVIL", width / 2, y, fontBold, 11, rgb(0.04, 0.16, 0.11));
    y -= 24;
    page.drawText(cleanPdfText(`Prénoms et Nom : ${params.issuedByName.toUpperCase()}`), {
      x: 56,
      y,
      size: 9.5,
      font: fontBold,
    });
    y -= 18;
    page.drawText(cleanPdfText(`Fait à Niamey, le ${issuedParts}`), { x: 56, y, size: 9.5, font });
    y -= 18;
    page.drawText(cleanPdfText('Signature et cachet officiel : Certifié électroniquement'), {
      x: 56,
      y,
      size: 8.5,
      font: fontItalic,
      color: rgb(0.28, 0.35, 0.31),
    });

    // Dashed perforation line + Pour Copie Certifiée Conforme
    y -= 28;
    page.drawLine({
      start: { x: 46, y },
      end: { x: width - 46, y },
      thickness: 0.7,
      dashArray: [4, 3],
      color: rgb(0.4, 0.45, 0.42),
    });

    // Red certification box on left
    page.drawRectangle({
      x: 54,
      y: y - 76,
      width: 170,
      height: 58,
      borderColor: rgb(0.68, 0.12, 0.12),
      borderWidth: 1.2,
    });
    drawCenteredText(page, 'Pour copie certifiée conforme à l’original', 139, y - 32, fontBold, 6.8, rgb(0.68, 0.12, 0.12));
    page.drawText(cleanPdfText(`Délivré le : ${formatDateSlash(params.issuedAt.slice(0, 10))}`), {
      x: 64,
      y: y - 48,
      size: 7.5,
      font,
      color: rgb(0.68, 0.12, 0.12),
    });
    page.drawText(cleanPdfText(`Taxe perçue : ${(app.feeAmountXof || 1000).toLocaleString('fr-FR')} FCFA`), {
      x: 64,
      y: y - 62,
      size: 7.5,
      font: fontBold,
      color: rgb(0.68, 0.12, 0.12),
    });

    // Blue official round seal
    drawOfficialSeal(
      page,
      width / 2,
      y - 48,
      34,
      'RÉPUBLIQUE DU NIGER',
      'ÉTAT CIVIL',
      'COPIE CONFORME',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );

    // Right Greffier / Officier certification block (with Minister digital signature when configured)
    page.drawText('Pour Copie Certifiée Conforme', { x: width - 210, y: y - 16, size: 8.8, font: fontBold });
    page.drawText(cleanPdfText(`Niamey, le ${issuedParts}`), { x: width - 210, y: y - 28, size: 8.2, font });
    if (params.signatory?.ministerName) {
      drawMinisterBadgeInline(
        page,
        width - 215,
        y - 72,
        175,
        params.signatory.ministerTitle,
        params.signatory.ministerName,
        ministerSigImg,
        fontBold,
        fontItalic,
        font
      );
    } else {
      page.drawText("L'OFFICIER D'ÉTAT CIVIL", { x: width - 210, y: y - 48, size: 9, font: fontBold, color: rgb(0.04, 0.24, 0.15) });
      page.drawText(cleanPdfText(`Signé numériquement · N° ${params.documentNumber}`), {
        x: width - 210,
        y: y - 62,
        size: 7.2,
        font: fontItalic,
        color: rgb(0.35, 0.42, 0.38),
      });
    }

    drawVerificationFooter(page, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);
  } else if (params.template === 'casier_judiciaire') {
    // -------------------------------------------------------------------------
    // TEMPLATE 2 : BULLETIN N° 3 DU CASIER JUDICIAIRE
    // -------------------------------------------------------------------------
    const tribunal = formatTribunalLabel(c.tribunalCompetent);
    const parents = parseParentsFromFiliation(c.filiationComplete);
    const acteRef = cleanPdfText(c.numeroActeNaissance || 'Conforme au dossier');
    const issuedDate = formatDateFrench(params.issuedAt.slice(0, 10));

    // Top Header
    page.drawText('République du Niger', { x: 46, y: height - 52, size: 10.5, font: fontBold });
    page.drawText("Cour d'Appel de Niamey", { x: 46, y: height - 68, size: 9.5, font });
    const tribunalText = cleanPdfText(tribunal);
    const tribunalSize = fontBold.widthOfTextAtSize(tribunalText, 9.2) > 228 ? 8.0 : 9.2;
    page.drawText(tribunalText, { x: 46, y: height - 83, size: tribunalSize, font: fontBold });
    page.drawText('MINISTÈRE DE LA JUSTICE ET DES DROITS HUMAINS', {
      x: 46,
      y: height - 98,
      size: 7.8,
      font: fontItalic,
      color: rgb(0.28, 0.34, 0.31),
    });

    drawCenteredText(page, 'BULLETIN N° 3', width - 165, height - 58, fontBold, 14.5, rgb(0.04, 0.16, 0.11));
    drawCenteredText(page, 'DU CASIER JUDICIAIRE', width - 165, height - 76, fontBold, 12.5, rgb(0.04, 0.16, 0.11));

    if (emblem) {
      page.drawImage(emblem, { x: width / 2 - 28, y: height - 122, width: 56, height: 38, opacity: 0.9 });
    }

    drawTricolorBar(page, 46, height - 134, width - 92, 3);

    // Number box + Fiscal stamps
    page.drawText(cleanPdfText(`N° ${params.documentNumber}`), {
      x: 46,
      y: height - 168,
      size: 13.5,
      font: fontBold,
      color: rgb(0.06, 0.18, 0.56),
    });
    drawFiscalStampBox(page, 46, height - 232, '200 FCFA', font, fontBold);
    drawFiscalStampBox(page, 132, height - 232, '1 000 FCFA', font, fontBold);

    // Identity block (right side)
    const idX = 232;
    const idLineEnd = width - 46;
    const idFields: [string, string][] = [
      ['Le (la) nommé(e) :', app.applicant.fullName.toUpperCase()],
      ['Fils (fille) de :', parents.father.toUpperCase()],
      ['Et de :', parents.mother.toUpperCase()],
      ['Né(e) le :', formatDateSlash(app.applicant.birthDate)],
      ['À :', cleanPdfText(app.applicant.birthPlace || 'Niamey').toUpperCase()],
      ['Domicile :', cleanPdfText(app.applicant.address || 'Niamey')],
      ['Profession :', cleanPdfText(c.profession || 'Non renseignée')],
      ['État-Civil :', formatMaritalLabel(c.situationMatrimoniale)],
      ['Nationalité :', cleanPdfText(app.applicant.nationality || 'Nigérienne')],
    ];

    let iy = height - 160;
    for (const [label, val] of idFields) {
      page.drawText(cleanPdfText(label), { x: idX, y: iy, size: 8.8, font, color: rgb(0.2, 0.24, 0.22) });
      const labelW = font.widthOfTextAtSize(cleanPdfText(label), 8.8) + 8;
      page.drawText(cleanPdfText(val).slice(0, 38), { x: idX + labelW, y: iy, size: 9.2, font: fontBold, color: rgb(0.05, 0.1, 0.35) });
      page.drawLine({
        start: { x: idX + labelW - 2, y: iy - 2.5 },
        end: { x: idLineEnd, y: iy - 2.5 },
        thickness: 0.5,
        color: rgb(0.65, 0.7, 0.67),
      });
      iy -= 21;
    }

    // 6-column table
    const tableTop = iy - 22;
    const tableHeight = 205;
    const tableBottom = tableTop - tableHeight;
    const headerHeight = 42;
    const colWidths = [74, 78, 86, 82, 82, width - 92 - (74 + 78 + 86 + 82 + 82)];
    const headers = [
      'Date des\ncondamnations',
      'Cours ou\nTribunaux',
      'Nature des\ncrimes et\ndélits',
      'Date précise\ndes crimes\net délits',
      'Nature et\ndurée\ndes peines',
      'Observations',
    ];

    page.drawRectangle({
      x: 46,
      y: tableBottom,
      width: width - 92,
      height: tableHeight,
      borderColor: rgb(0.2, 0.24, 0.22),
      borderWidth: 0.9,
    });
    page.drawRectangle({
      x: 46,
      y: tableTop - headerHeight,
      width: width - 92,
      height: headerHeight,
      color: rgb(0.94, 0.96, 0.95),
      borderColor: rgb(0.2, 0.24, 0.22),
      borderWidth: 0.7,
    });

    let cx = 46;
    headers.forEach((hText, idx) => {
      const cw = colWidths[idx];
      if (idx > 0) {
        page.drawLine({
          start: { x: cx, y: tableTop },
          end: { x: cx, y: tableBottom },
          thickness: 0.6,
          color: rgb(0.25, 0.28, 0.26),
        });
      }
      const hLines = hText.split('\n');
      hLines.forEach((line, li) => {
        drawCenteredText(
          page,
          line,
          cx + cw / 2,
          tableTop - 13 - li * 10,
          fontBold,
          7.6,
          rgb(0.1, 0.14, 0.12)
        );
      });
      cx += cw;
    });

    // Diagonal strike-through indicating NÉANT (no convictions)
    const obsColX = 46 + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4];
    page.drawLine({
      start: { x: 52, y: tableBottom + 16 },
      end: { x: obsColX - 8, y: tableTop - headerHeight - 16 },
      thickness: 1.1,
      color: rgb(0.45, 0.48, 0.47),
      opacity: 0.8,
    });
    page.drawText('NÉANT', {
      x: 205,
      y: tableBottom + 78,
      size: 18,
      font: fontBold,
      color: rgb(0.32, 0.36, 0.34),
      opacity: 0.55,
      rotate: degrees(19),
    });

    // Observations cell text
    const obsLines = [
      'Vu et identifié(e) à l’aide',
      "d'un extrait d'acte de",
      'naissance ou jugement',
      'supplétif :',
      `Réf. : ${acteRef.slice(0, 22)}`,
      `Lieu : ${(app.applicant.birthPlace || 'Niamey').slice(0, 22)}`,
      `Usage : ${cleanPdfText(c.usageBulletin || 'Administratif').slice(0, 20)}`,
    ];
    let oy = tableTop - headerHeight - 18;
    for (const ol of obsLines) {
      page.drawText(cleanPdfText(ol), { x: obsColX + 6, y: oy, size: 7.4, font, color: rgb(0.12, 0.16, 0.35) });
      oy -= 14;
    }

    // Bottom Parquet (Procureur de la République) & Greffier en Chef signatures and seals
    // Note: Le Ministre de la Justice ne signe PAS le Bulletin N° 3 du casier judiciaire.
    const prosecutorTitle = cleanPdfText(
      params.signatory?.prosecutorTitle || 'LE PROCUREUR DE LA RÉPUBLIQUE'
    ).toUpperCase();
    const prosecutorName = cleanPdfText(params.signatory?.prosecutorName || '');
    const greffierTitle = cleanPdfText(
      params.signatory?.directorTitle || 'LE GREFFIER EN CHEF'
    ).toUpperCase();
    const greffierName = cleanPdfText(
      params.signatory?.directorName || 'Greffe en Chef — TGI Hors Classe de Niamey'
    );

    const sigY = tableBottom - 36;
    const procX = 148;
    const grefX = width - 148;

    // Left block: Procureur de la République (Parquet)
    drawCenteredText(page, 'VU AU PARQUET', procX, sigY, fontBold, 10);
    drawCenteredText(page, prosecutorTitle.slice(0, 38), procX, sigY - 14, fontBold, 8.4);
    drawCenteredText(page, issuedDate, procX, sigY - 26, font, 8.3, rgb(0.06, 0.18, 0.56));
    if (prosecutorSigImg) {
      const dims = prosecutorSigImg.scaleToFit(108, 32);
      page.drawImage(prosecutorSigImg, {
        x: procX - dims.width / 2,
        y: sigY - 62,
        width: dims.width,
        height: dims.height,
      });
    } else {
      drawSignatureFlourish(page, procX, sigY - 46, rgb(0.06, 0.18, 0.56));
    }
    if (prosecutorName && !prosecutorName.toLowerCase().includes('parquet du tgi')) {
      drawCenteredText(page, prosecutorName.slice(0, 38), procX, sigY - 66, fontBold, 8.0, rgb(0.06, 0.18, 0.56));
    }
    drawOfficialSeal(
      page,
      procX,
      sigY - 108,
      34,
      'RÉPUBLIQUE DU NIGER',
      'LE PROCUREUR',
      'TGI / PARQUET',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );

    // Right block: Greffier en Chef
    drawCenteredText(page, `Niamey, le ${issuedDate}`, grefX, sigY, font, 9.2);
    drawCenteredText(page, greffierTitle.slice(0, 34), grefX, sigY - 14, fontBold, 9.0);
    if (directorSigImg) {
      const dims = directorSigImg.scaleToFit(108, 32);
      page.drawImage(directorSigImg, {
        x: grefX - dims.width / 2,
        y: sigY - 58,
        width: dims.width,
        height: dims.height,
      });
    } else {
      drawSignatureFlourish(page, grefX, sigY - 44, rgb(0.62, 0.1, 0.1));
    }
    drawCenteredText(page, greffierName.slice(0, 42), grefX, sigY - 66, fontBold, 8.0, rgb(0.45, 0.08, 0.08));
    drawOfficialSeal(
      page,
      grefX,
      sigY - 108,
      34,
      'RÉPUBLIQUE DU NIGER',
      'GREFFIER EN CHEF',
      'TGI / JUSTICE',
      fontBold,
      rgb(0.62, 0.1, 0.1)
    );

    drawVerificationFooter(page, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);
  } else if (params.template === 'certificat_nationalite') {
    // -------------------------------------------------------------------------
    // TEMPLATE 3 : CERTIFICAT DE NATIONALITÉ
    // -------------------------------------------------------------------------
    const tribunal = formatTribunalLabel(c.tribunalResidence);
    const fondement = formatFondementClause(c.fondementDemande);
    const issuedDate = formatDateFrench(params.issuedAt.slice(0, 10));
    const refParent = cleanPdfText(c.referenceParent || 'Justificatif versé au dossier');

    // Top Header
    page.drawText('République du Niger', { x: 46, y: height - 52, size: 10.5, font: serifBold });
    page.drawText("Cour d'Appel de Niamey", { x: 46, y: height - 67, size: 9.5, font: serif });
    page.drawText(tribunal.slice(0, 44), { x: 46, y: height - 83, size: 9.8, font: fontBold });

    if (emblem) {
      page.drawImage(emblem, { x: width / 2 - 30, y: height - 92, width: 60, height: 40, opacity: 0.94 });
    }

    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', width - 128, height - 54, fontBold, 9.2);
    drawCenteredText(page, 'FRATERNITÉ - TRAVAIL - PROGRÈS', width - 128, height - 68, font, 7.6, rgb(0.28, 0.34, 0.31));

    drawTricolorBar(page, 46, height - 108, width - 92, 3);

    // Title
    drawCenteredText(
      page,
      `CERTIFICAT DE NATIONALITÉ N° ${params.documentNumber}`,
      width / 2,
      height - 150,
      fontBold,
      17.5,
      rgb(0.05, 0.14, 0.1)
    );
    page.drawLine({
      start: { x: 74, y: height - 158 },
      end: { x: width - 74, y: height - 158 },
      thickness: 1.1,
      color: rgb(0.055, 0.541, 0.306),
    });

    // Legal preamble
    let y = height - 196;
    const legalLines = wrapText(
      "En vertu des articles 30 et 31 de l'Ordonnance N° 84-33 du 23 Août 1984 portant Code de la Nationalité Nigérienne et son décret d'application N° 84-132/PCMS/MJ du 23 Août 1984, modifié par l'Ordonnance N° 99-17 du 04 Juin 1999 ;",
      serif,
      11.2,
      width - 108
    );
    for (const line of legalLines) {
      page.drawText(line, { x: 54, y, size: 11.2, font: serif, color: rgb(0.1, 0.14, 0.12) });
      y -= 17;
    }

    y -= 10;
    page.drawText(cleanPdfText(`Vu l'article ${fondement.article} de l'Ordonnance susvisée ;`), {
      x: 54,
      y,
      size: 11.2,
      font: serifBold,
    });
    y -= 22;
    page.drawText("Vu les pièces ci-dessous accompagnant la demande de l'intéressé(e) :", {
      x: 54,
      y,
      size: 11,
      font: serif,
    });

    // Numbered pieces list
    y -= 30;
    const pieces: string[] = [
      `1) - Vu un extrait d'acte de naissance concernant le (la) nommé(e) ${app.applicant.fullName.toUpperCase()}, né(e) le ${formatDateFrench(app.applicant.birthDate)} à ${cleanPdfText(app.applicant.birthPlace || 'Niamey').toUpperCase()} ;`,
      `2) - Vu le justificatif de filiation / nationalité produit (${refParent}) ;`,
      `3) - Vu la pièce d'identité ou justificatif de résidence N° ${cleanPdfText(app.applicant.idNumber || 'Vérifié au dossier')} et les pièces annexées à la demande N° ${app.referenceCode} ;`,
    ];
    for (const piece of pieces) {
      const pLines = wrapText(piece, font, 10, width - 128);
      for (const pl of pLines) {
        page.drawText(pl, { x: 64, y, size: 10, font, color: rgb(0.12, 0.16, 0.14) });
        y -= 15.5;
      }
      y -= 14;
    }

    // Certification clause
    y -= 16;
    page.drawRectangle({
      x: 48,
      y: y - 78,
      width: width - 96,
      height: 92,
      color: rgb(0.975, 0.985, 0.978),
      borderColor: rgb(0.75, 0.82, 0.78),
      borderWidth: 0.9,
    });
    page.drawText(cleanPdfText(`Le Président du ${tribunal} certifie que :`), {
      x: 62,
      y: y - 4,
      size: 10.6,
      font: serifBold,
      color: rgb(0.04, 0.24, 0.15),
    });
    const certBody = wrapText(
      `${app.applicant.fullName.toUpperCase()} est Nigérien(ne) en vertu de l'article ${fondement.article} de l'Ordonnance N° 84-33 du 23 Août 1984 portant Code de la Nationalité Nigérienne ${fondement.description}.`,
      serif,
      11.2,
      width - 124
    );
    let cy = y - 24;
    for (const cl of certBody) {
      page.drawText(cl, { x: 62, y: cy, size: 11.2, font: serif, color: rgb(0.06, 0.1, 0.08) });
      cy -= 17;
    }

    y -= 104;
    page.drawText(
      cleanPdfText(`En foi de quoi le présent certificat a été délivré à ${app.applicant.fullName.toUpperCase()}.`),
      { x: 54, y, size: 10.8, font: serifBold }
    );

    // Stamps & signature
    const footY = y - 52;
    drawFiscalStampBox(page, 54, footY - 26, '1 000 F', font, fontBold);
    drawFiscalStampBox(page, 54, footY - 76, '500 F', font, fontBold);

    drawOfficialSeal(
      page,
      245,
      footY - 40,
      40,
      'RÉPUBLIQUE DU NIGER',
      'GARDE DES SCEAUX',
      'JUSTICE / TGI',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );

    drawCenteredText(page, `Fait en notre Cabinet, le ${issuedDate}`, width - 155, footY - 2, serif, 10);
    drawCenteredText(page, 'LE PRÉSIDENT DU TRIBUNAL', width - 155, footY - 22, fontBold, 10, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page, cleanPdfText(params.issuedByName), width - 155, footY - 38, fontItalic, 8.4, rgb(0.32, 0.38, 0.35));
    drawOfficialSeal(
      page,
      width - 155,
      footY - 82,
      32,
      'TGI HORS CLASSE',
      'CERTIFIÉ',
      params.documentNumber.slice(0, 12),
      fontBold,
      rgb(0.76, 0.29, 0.0)
    );

    drawVerificationFooter(page, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);
  } else if (params.template === 'attestation_bac') {
    // -------------------------------------------------------------------------
    // TEMPLATE 4 : DIPLÔME DE BACHELIER DE L'ENSEIGNEMENT DU SECOND DEGRÉ
    // Reproduction officielle paysage A4 (MESRIT / OBEECS — République du Niger)
    // -------------------------------------------------------------------------
    const numAtt = cleanPdfText(c.numeroAttestation || params.documentNumber);
    const serieFull = formatBacSeriesFullLabel(String(c.serie || 'D'));
    const delibParts = parseDateParts(String(c.dateDeliberation || params.issuedAt.slice(0, 10)));
    const delibUpper = `${Number(delibParts.day)} ${MONTHS_FR[delibParts.monthIdx]} ${delibParts.year}`;
    const birthDisplay = formatDateFrench(app.applicant.birthDate);
    const birthPlace = cleanPdfText(app.applicant.birthPlace || 'Niamey');
    const holderName = cleanPdfText(app.applicant.fullName).toUpperCase();
    const regNumber = cleanPdfText(
      String(c.numeroEnregistrement || `${delibParts.year.slice(-2)}/${delibParts.month}/${numAtt.replace(/[^0-9]/g, '').slice(0, 5) || '16782'}`)
    );
    const issuedParts = parseDateParts(params.issuedAt.slice(0, 10));
    const issuedDateShort = `${issuedParts.day} ${MONTHS_FR[issuedParts.monthIdx].slice(0, 4)}. ${issuedParts.year}`;

    const directorTitle = cleanPdfText(
      params.signatory?.directorTitle || "Le Directeur Général de l'OBEECS"
    );
    const directorName = cleanPdfText(params.signatory?.directorName || 'Pr ALHOU Bassirou');
    const ministerTitle = cleanPdfText(
      params.signatory?.ministerTitle || "Le Ministre de l'ES/R/IT"
    );
    const ministerName = cleanPdfText(params.signatory?.ministerName || 'Pr MAMADOU Saïdou');

    // Ornate classical guilloché border
    drawOrnamentalGuillocheBorder(page, width, height);

    // Subtle center watermark Coat of Arms
    if (emblem) {
      page.drawImage(emblem, {
        x: width / 2 - 115,
        y: height / 2 - 80,
        width: 230,
        height: 155,
        opacity: 0.045,
      });
    }

    // Dual symmetric Coat of Arms (left & right)
    if (emblem) {
      page.drawImage(emblem, { x: 84, y: height - 150, width: 108, height: 74 });
      page.drawImage(emblem, { x: width - 192, y: height - 150, width: 108, height: 74 });
    }

    // Centered Sovereign Header (exact official hierarchy)
    const inkDark = rgb(0.08, 0.1, 0.09);
    const inkCrimson = rgb(0.45, 0.22, 0.2);
    const inkBlueStamp = rgb(0.11, 0.19, 0.52);

    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', width / 2, height - 92, serifBold, 14.5, inkDark);
    drawCenteredText(page, 'Fraternité - Travail - Progrès', width / 2, height - 106, serifItalic, 10.5, rgb(0.22, 0.26, 0.24));
    drawCenteredText(
      page,
      "MINISTÈRE DE L'ENSEIGNEMENT SUPÉRIEUR, DE LA RECHERCHE ET DE L'INNOVATION TECHNOLOGIQUE",
      width / 2,
      height - 126,
      serifBold,
      8.6,
      inkDark
    );
    drawCenteredText(
      page,
      "OFFICE DU BACCALAURÉAT, DES ÉQUIVALENCES ET",
      width / 2,
      height - 144,
      serifBold,
      10.5,
      inkDark
    );
    drawCenteredText(
      page,
      'DES EXAMENS ET CONCOURS DU SUPÉRIEUR',
      width / 2,
      height - 157,
      serifBold,
      10.5,
      inkDark
    );

    // Monumental Serif Title
    drawCenteredText(
      page,
      'DIPLÔME DE BACHELIER',
      width / 2,
      height - 200,
      serif,
      27.5,
      inkDark
    );
    drawCenteredText(
      page,
      "DE L'ENSEIGNEMENT DU SECOND DEGRÉ",
      width / 2,
      height - 228,
      serif,
      22,
      inkDark
    );

    // Body decree & conferral text (left aligned with clean generous margins)
    const lx = 88;
    let y = height - 270;

    page.drawText(
      cleanPdfText('Vu le décret n°2020-808/PRN/MESRI du 6 novembre 2020, portant réorganisation du Baccalauréat'),
      { x: lx, y, size: 11.2, font: serifBold, color: inkDark }
    );
    y -= 23;

    page.drawText('Vu', { x: lx, y, size: 11.5, font: serifBold, color: inkDark });
    page.drawText(
      cleanPdfText("  l'Attestation de Réussite au Grade de Bachelier de l'Enseignement du Second Degré"),
      { x: lx + 16, y, size: 11.5, font: serif, color: inkDark }
    );
    y -= 23;

    // N° & Série row
    page.drawText('N°', { x: lx, y, size: 11.5, font: serif, color: inkDark });
    page.drawText(numAtt, { x: lx + 30, y, size: 12, font: fontBold, color: inkDark });
    page.drawText('Série', { x: lx + 146, y, size: 11.5, font: serif, color: inkDark });
    const serieLines = wrapText(serieFull, fontBold, 10.6, width - lx - 196 - 68);
    page.drawText(serieLines[0] || serieFull, { x: lx + 190, y, size: 10.6, font: fontBold, color: inkDark });
    y -= 22;

    // Délivrée par...
    page.drawText('délivrée par le Président du Jury, le', { x: lx, y, size: 11.5, font: serif, color: inkDark });
    page.drawText(delibUpper, { x: lx + 188, y, size: 11.5, font: fontBold, color: inkDark });
    y -= 23;

    // est conféré à ...
    page.drawText('est conféré à', { x: lx, y, size: 11.5, font: serif, color: inkDark });
    page.drawText(holderName, { x: lx + 82, y, size: 12.8, font: fontBold, color: inkDark });
    y -= 23;

    // né(e) le ... à ...
    page.drawText('né(e) le', { x: lx, y, size: 11.5, font: serif, color: inkDark });
    page.drawText(birthDisplay, { x: lx + 56, y, size: 11.5, font: fontBold, color: inkDark });
    const birthEndX = lx + 56 + fontBold.widthOfTextAtSize(birthDisplay, 11.5) + 22;
    page.drawText('à', { x: birthEndX, y, size: 11.5, font: serif, color: inkDark });
    page.drawText(birthPlace, { x: birthEndX + 18, y, size: 11.5, font: fontBold, color: inkDark });
    y -= 23;

    // Conferral sentence
    page.drawText('le', { x: lx, y, size: 11.5, font: serif, color: inkDark });
    const midItal = "Diplôme de Bachelier de l'Enseignement du Second Degré";
    page.drawText(midItal, { x: lx + 14, y, size: 12.2, font: serifItalic, color: inkDark });
    const midW = serifItalic.widthOfTextAtSize(midItal, 12.2);
    page.drawText(', pour en jouir avec les droits et', {
      x: lx + 14 + midW,
      y,
      size: 11.5,
      font: serif,
      color: inkDark,
    });
    y -= 20;
    page.drawText('prérogatives qui y sont attachés.', { x: lx, y, size: 11.5, font: serif, color: inkDark });

    // 3-Column Official Signature Band
    const sigBaseY = 128;

    // Column 1: Signature de l'Impétrant
    drawCenteredText(page, "Signature de l'Impétrant", 175, sigBaseY + 46, serifItalic, 8.2, inkDark);
    page.drawLine({
      start: { x: 105, y: sigBaseY + 8 },
      end: { x: 245, y: sigBaseY + 8 },
      thickness: 0.5,
      color: rgb(0.55, 0.5, 0.4),
    });

    // Column 2: Le Directeur Général de l'OBEECS
    const dgCenterX = width / 2;
    drawCenteredText(page, directorTitle, dgCenterX, sigBaseY + 46, serifBold, 8.5, inkDark);
    if (directorSigImg) {
      const dims = directorSigImg.scaleToFit(126, 40);
      page.drawImage(directorSigImg, {
        x: dgCenterX - dims.width / 2,
        y: sigBaseY + 2,
        width: dims.width,
        height: dims.height,
      });
    } else {
      drawSignatureFlourish(page, dgCenterX, sigBaseY + 22, inkBlueStamp);
    }
    drawCenteredText(page, directorName, dgCenterX, sigBaseY - 12, fontBold, 11, inkCrimson);

    // Column 3: Le Ministre de l'ES/R/IT (Digital signature from Superadmin / Minister sign action)
    const minCenterX = width - 175;
    drawCenteredText(page, ministerTitle, minCenterX, sigBaseY + 46, serifBold, 8.5, inkDark);
    if (ministerSigImg) {
      const dims = ministerSigImg.scaleToFit(126, 40);
      page.drawImage(ministerSigImg, {
        x: minCenterX - dims.width / 2,
        y: sigBaseY + 2,
        width: dims.width,
        height: dims.height,
      });
    } else {
      drawSignatureFlourish(page, minCenterX, sigBaseY + 22, rgb(0.18, 0.14, 0.34));
    }
    drawCenteredText(page, ministerName, minCenterX, sigBaseY - 12, fontBold, 11, inkCrimson);
    drawCenteredText(
      page,
      `Signature numérique · ${params.verificationCode}`,
      minCenterX,
      sigBaseY - 23,
      font,
      6.2,
      rgb(0.32, 0.36, 0.33)
    );

    // Bottom Disclaimer & Official Registration Block
    page.drawText('Il ne sera pas délivré de duplicata de ce diplôme.', {
      x: 88,
      y: 72,
      size: 8.6,
      font: serifItalic,
      color: inkDark,
    });

    const regX = width - 295;
    page.drawText('Fait à Niamey, le', { x: regX, y: 80, size: 9, font: serifItalic, color: inkDark });
    // Authentic blue-ink date stamp
    page.drawText(issuedDateShort, { x: regX + 76, y: 80, size: 11, font: fontBold, color: inkBlueStamp });
    page.drawText('Diplôme enregistré sous le N°', { x: regX, y: 66, size: 9, font: serifItalic, color: inkDark });
    page.drawText(regNumber, { x: regX + 122, y: 66, size: 10, font: fontBold, color: inkDark });

    // Micro verification strip along inner bottom border
    drawCenteredText(
      page,
      `ADS GOV360 · République du Niger · Réf. ${app.referenceCode} · Émis le ${params.issuedAt} · Contrôle : ${params.verificationCode}`,
      width / 2,
      36,
      font,
      5.8,
      rgb(0.36, 0.33, 0.24)
    );
  } else if (params.template === 'convocation_passeport') {
    // -------------------------------------------------------------------------
    // TEMPLATE 5 : AVIS DE DISPONIBILITÉ & CONVOCATION RETRAIT PASSEPORT (DST / MAEC)
    // -------------------------------------------------------------------------
    const isConsular = app.typeId === 'app-passeport-consulaire';
    const isRenewal = app.typeId === 'app-passeport-renouvellement';
    const issuedDate = formatDateFrench(params.issuedAt.slice(0, 10));

    const centreMap: Record<string, string> = {
      niamey_dst: 'Niamey — Direction de la Surveillance du Territoire (DST)',
      maradi_dst: 'Maradi — Antenne régionale DST',
      maradi: 'Maradi — Antenne régionale DST',
      zinder_dst: 'Zinder — Antenne régionale DST',
      zinder: 'Zinder — Antenne régionale DST',
      tahoua_dst: 'Tahoua — Antenne régionale DST',
      tahoua: 'Tahoua — Antenne régionale DST',
      agadez_dst: 'Agadez — Antenne régionale DST',
      agadez: 'Agadez — Antenne régionale DST',
      maec_niamey: 'Niamey — Guichet central MAEC/NE (titres diplomatiques et de service)',
      maec_ambassade: "Ambassade / Consulat du Niger — Nigériens à l'Extérieur",
      amb_paris: 'Ambassade du Niger — Paris',
      amb_bruxelles: 'Ambassade du Niger — Bruxelles',
      amb_rabat: 'Ambassade du Niger — Rabat',
      amb_abidjan: 'Ambassade du Niger — Abidjan',
      amb_dakar: 'Ambassade du Niger — Dakar',
      amb_washington: 'Ambassade du Niger — Washington',
      cons_jeddah: 'Consulat Général du Niger — Djeddah',
      cons_kano: 'Consulat Général du Niger — Kano',
    };

    const rawDesk = String(c.posteDiplomatique || c.centreEnrolement || '');
    const pickupDesk =
      centreMap[rawDesk] ||
      (isConsular
        ? 'Poste diplomatique / consulaire MAEC/NE'
        : 'Niamey — Direction de la Surveillance du Territoire (DST)');

    const typeTitreMap: Record<string, string> = {
      consulaire_ordinaire: "Passeport ordinaire biométrique (Nigériens à l'Extérieur)",
      service: 'Passeport de service',
      diplomatique: 'Passeport diplomatique',
    };
    const titreLabel = isConsular
      ? typeTitreMap[String(c.typeTitre || 'consulaire_ordinaire')] || 'Passeport biométrique MAEC/NE'
      : isRenewal
      ? 'Renouvellement de passeport ordinaire biométrique'
      : 'Passeport ordinaire biométrique (Première délivrance)';

    const motifLabel = cleanPdfText(
      c.motifRenouvellement || c.motifDemande || c.motifVoyage || 'Délivrance officielle'
    ).replace(/_/g, ' ');

    // Header
    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', 185, height - 48, fontBold, 11);
    drawCenteredText(page, 'FRATERNITÉ - TRAVAIL - PROGRÈS', 185, height - 62, font, 7.6, rgb(0.3, 0.36, 0.33));
    drawCenteredText(
      page,
      isConsular
        ? "MINISTÈRE DES AFFAIRES ÉTRANGÈRES, DE LA COOPÉRATION"
        : "MINISTÈRE DE L'INTÉRIEUR ET DE LA SÉCURITÉ PUBLIQUE",
      185,
      height - 80,
      fontBold,
      7.8,
      rgb(0.05, 0.24, 0.15)
    );
    drawCenteredText(
      page,
      isConsular
        ? "ET DES NIGÉRIENS À L'EXTÉRIEUR (MAEC/NE)"
        : 'DIRECTION DE LA SURVEILLANCE DU TERRITOIRE (DST)',
      185,
      height - 92,
      fontBold,
      7.8,
      rgb(0.05, 0.24, 0.15)
    );

    if (emblem) {
      page.drawImage(emblem, { x: width - 122, y: height - 98, width: 68, height: 46, opacity: 0.94 });
    }
    drawTricolorBar(page, 46, height - 114, width - 92, 3.2);

    // Status banner
    page.drawRectangle({
      x: 46,
      y: height - 178,
      width: width - 92,
      height: 48,
      color: rgb(0.043, 0.239, 0.149),
    });
    drawCenteredText(
      page,
      'AVIS DE DISPONIBILITÉ DE PASSEPORT BIOMÉTRIQUE',
      width / 2,
      height - 150,
      fontBold,
      14,
      rgb(1, 1, 1)
    );
    drawCenteredText(
      page,
      `CONVOCATION DE RETRAIT N° ${params.documentNumber}`,
      width / 2,
      height - 166,
      fontBold,
      9.8,
      rgb(0.98, 0.78, 0.48)
    );

    // Co-management badge
    page.drawRectangle({
      x: 46,
      y: height - 208,
      width: width - 92,
      height: 22,
      color: rgb(0.91, 0.96, 0.93),
      borderColor: rgb(0.055, 0.541, 0.306),
      borderWidth: 0.7,
    });
    drawCenteredText(
      page,
      'Coordination interministérielle : MISP (DST) & MAEC/NE (Affaires Consulaires et Nigériens à l’Extérieur)',
      width / 2,
      height - 200,
      fontBold,
      8.1,
      rgb(0.04, 0.28, 0.17)
    );

    // Applicant & passport summary
    let y = height - 242;
    const drawInfoRow = (label: string, val: string, idx: number) => {
      if (idx % 2 === 0) {
        page.drawRectangle({
          x: 46,
          y: y - 5,
          width: width - 92,
          height: 22,
          color: rgb(0.975, 0.985, 0.978),
        });
      }
      page.drawText(cleanPdfText(label), { x: 56, y, size: 9, font, color: rgb(0.32, 0.39, 0.35) });
      page.drawText(cleanPdfText(val).slice(0, 62), { x: 228, y, size: 9.4, font: fontBold, color: rgb(0.04, 0.1, 0.08) });
      y -= 22;
    };

    const infoRows: [string, string][] = [
      ['Référence du dossier :', app.referenceCode],
      ['Titulaire :', app.applicant.fullName.toUpperCase()],
      ['Date et lieu de naissance :', `${formatDateFrench(app.applicant.birthDate)} à ${app.applicant.birthPlace || 'Niamey'}`],
      ['Nationalité :', app.applicant.nationality || 'Nigérienne'],
      ['N° pièce d’identité :', app.applicant.idNumber || 'Vérifié au dossier'],
      ['Catégorie de titre :', titreLabel],
      ['Objet / motif :', motifLabel],
      ...(c.ancienPasseportNumero ? [['Ancien passeport déclaré :', String(c.ancienPasseportNumero)] as [string, string]] : []),
      ...(c.numeroImmatriculationConsulaire ? [['Réf. consulaire / mission :', String(c.numeroImmatriculationConsulaire)] as [string, string]] : []),
      ['Guichet de retrait :', pickupDesk],
      ['Date de notification :', issuedDate],
    ];
    infoRows.forEach(([l, v], idx) => drawInfoRow(l, v, idx));

    // Pickup box
    y -= 18;
    page.drawRectangle({
      x: 46,
      y: y - 108,
      width: width - 92,
      height: 118,
      color: rgb(1, 0.975, 0.92),
      borderColor: rgb(0.878, 0.353, 0.0),
      borderWidth: 1.1,
    });
    page.drawText('CONSIGNES OBLIGATOIRES POUR LE RETRAIT DU TITRE', {
      x: 60,
      y: y - 6,
      size: 10,
      font: fontBold,
      color: rgb(0.76, 0.29, 0.0),
    });
    const checklist = [
      '1. Se présenter personnellement muni(e) du présent avis de disponibilité (imprimé ou numérique).',
      "2. Présenter l'original de votre pièce d'identité ou carte consulaire ainsi que le récépissé de dépôt.",
      isRenewal
        ? "3. Remettre l'ancien passeport pour annulation administrative (ou la déclaration officielle de perte/vol)."
        : "3. En cas de mandat exceptionnel, fournir une procuration légalisée et la pièce du mandataire.",
      '4. Vérifier immédiatement les mentions imprimées sur la page biographique avant de quitter le guichet.',
      '5. Ce document ne constitue pas un titre de voyage ; seul le passeport biométrique délivré fait foi.',
    ];
    let cy = y - 26;
    for (const item of checklist) {
      const lines = wrapText(item, font, 8.9, width - 122);
      for (const ln of lines) {
        page.drawText(ln, { x: 60, y: cy, size: 8.9, font, color: rgb(0.18, 0.16, 0.1) });
        cy -= 13.5;
      }
      cy -= 2.5;
    }

    // Payment confirmation note if paid
    y -= 130;
    if (app.payment) {
      page.drawRectangle({
        x: 46,
        y: y - 26,
        width: width - 92,
        height: 36,
        color: rgb(0.91, 0.96, 0.93),
        borderColor: rgb(0.055, 0.541, 0.306),
        borderWidth: 0.7,
      });
      page.drawText(
        cleanPdfText(
          `Quittance enregistrée : N° ${app.payment.receiptNumber}   ·   Montant : ${app.payment.amountXof.toLocaleString('fr-FR')} FCFA   ·   Payé le ${app.payment.paidAt}`
        ),
        { x: 58, y: y - 12, size: 8.6, font: fontBold, color: rgb(0.04, 0.28, 0.17) }
      );
      y -= 48;
    }

    // Dual seals: DST & MAEC/NE
    const sealY = Math.max(122, y - 56);
    drawOfficialSeal(
      page,
      145,
      sealY,
      40,
      'MISP / NIGER',
      'DST',
      'TITRES BIOMÉTRIQUES',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );
    drawCenteredText(page, 'Pour le Directeur DST', 145, sealY - 52, fontBold, 8.5);

    drawOfficialSeal(
      page,
      width - 148,
      sealY,
      40,
      'MAEC/NE',
      'AFF. CONSULAIRES',
      'CERTIFIÉ CONFORME',
      fontBold,
      rgb(0.055, 0.44, 0.24)
    );
    if (params.signatory?.ministerName) {
      drawMinisterBadgeInline(
        page,
        width / 2 - 90,
        sealY - 22,
        180,
        params.signatory.ministerTitle,
        params.signatory.ministerName,
        ministerSigImg,
        fontBold,
        fontItalic,
        font
      );
    } else {
      drawCenteredText(page, cleanPdfText(params.issuedByName), width - 148, sealY - 52, fontItalic, 8.2, rgb(0.28, 0.34, 0.31));
    }

    drawVerificationFooter(page, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);
  } else if (params.template === 'creation_entreprise') {
    // -------------------------------------------------------------------------
    // TEMPLATE 6 : PACK OFFICIEL DE CRÉATION D'ENTREPRISE / SOCIÉTÉ (3 PAGES A4)
    //   Page 1 : Attestation d'Immatriculation RCCM
    //   Page 2 : Attestation d'Immatriculation Fiscale (NIF)
    //   Page 3 : Certificat de Création & Statuts Synthétiques (Guichet Unique)
    // -------------------------------------------------------------------------
    const issuedDate = formatDateFrench(params.issuedAt.slice(0, 10));
    const formeLabels: Record<string, { short: string; full: string; ohada: string; regime: string }> = {
      ei: {
        short: 'EI',
        full: 'Entreprise Individuelle (EI)',
        ohada: 'Acte Uniforme OHADA portant Droit Commercial Général',
        regime: 'Régime synthétique / Réel simplifié',
      },
      sarl: {
        short: 'SARL / SARLU',
        full: 'Société à Responsabilité Limitée (SARL / SARLU)',
        ohada: 'Acte Uniforme OHADA relatif aux Sociétés Commerciales et au GIE (AUSCGIE)',
        regime: 'Régime réel simplifié / Réel normal (IS)',
      },
      sas: {
        short: 'SAS / SASU',
        full: 'Société par Actions Simplifiée (SAS / SASU)',
        ohada: 'Acte Uniforme OHADA relatif aux Sociétés Commerciales et au GIE (AUSCGIE)',
        regime: 'Régime réel normal (IS)',
      },
      sa: {
        short: 'SA',
        full: 'Société Anonyme (SA)',
        ohada: 'Acte Uniforme OHADA relatif aux Sociétés Commerciales et au GIE (AUSCGIE)',
        regime: 'Régime réel normal (IS)',
      },
      gie: {
        short: 'GIE',
        full: "Groupement d'Intérêt Économique (GIE)",
        ohada: 'Acte Uniforme OHADA relatif aux Sociétés Commerciales et au GIE',
        regime: 'Régime fiscal des membres / Transparence',
      },
    };
    const fKey = String(c.formeJuridique || 'sarl').toLowerCase();
    const forme = formeLabels[fKey] || formeLabels.sarl;
    const denomination = cleanPdfText(c.denominationSociale || `Entreprise ${app.applicant.fullName}`).toUpperCase();
    const activite = cleanPdfText(c.secteurActivite || 'Prestations de services et commerce général');
    const capitalNum = Number(c.capitalSocialXof || 0);
    const capitalLabel =
      Number.isFinite(capitalNum) && capitalNum > 0
        ? `${capitalNum.toLocaleString('fr-FR')} FCFA`
        : fKey === 'ei'
        ? 'Sans capital minimum légal (patrimoine affecté)'
        : 'Conforme aux statuts déposés';

    // Deterministic NIF derived from documentNumber
    const digitsOnly = params.documentNumber.replace(/\D/g, '').slice(-5).padStart(5, '0');
    const nifNumber = `${digitsOnly}/R/${parseDateParts(params.issuedAt).year}`;
    const rccmNumber = params.documentNumber;

    // -------------------------------------------------------------------------
    // PAGE 1 : ATTESTATION D'IMMATRICULATION AU RCCM
    // -------------------------------------------------------------------------
    page.drawRectangle({
      x: 28,
      y: 28,
      width: width - 56,
      height: height - 56,
      borderColor: rgb(0.055, 0.44, 0.24),
      borderWidth: 1.4,
    });
    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', 180, height - 56, fontBold, 11);
    drawCenteredText(page, 'FRATERNITÉ - TRAVAIL - PROGRÈS', 180, height - 69, font, 7.6, rgb(0.3, 0.36, 0.33));
    drawCenteredText(page, 'MINISTÈRE DE LA JUSTICE · TRIBUNAL DE COMMERCE', 180, height - 86, fontBold, 8, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page, "GUICHET UNIQUE — MAISON DE L'ENTREPRISE DU NIGER", 180, height - 98, font, 7.6, rgb(0.28, 0.34, 0.31));
    if (emblem) {
      page.drawImage(emblem, { x: width - 118, y: height - 102, width: 64, height: 44, opacity: 0.94 });
    }
    drawTricolorBar(page, 44, height - 118, width - 88, 3);

    page.drawRectangle({
      x: 44,
      y: height - 178,
      width: width - 88,
      height: 46,
      color: rgb(0.043, 0.239, 0.149),
    });
    drawCenteredText(page, "ATTESTATION D'IMMATRICULATION AU RCCM", width / 2, height - 152, fontBold, 14.5, rgb(1, 1, 1));
    drawCenteredText(page, 'Registre du Commerce et du Crédit Mobilier · Page 1 / 3', width / 2, height - 168, font, 8.6, rgb(0.98, 0.78, 0.48));

    // RCCM Number Card
    page.drawRectangle({
      x: 44,
      y: height - 224,
      width: width - 88,
      height: 34,
      color: rgb(0.94, 0.97, 0.95),
      borderColor: rgb(0.055, 0.541, 0.306),
      borderWidth: 1,
    });
    drawCenteredText(page, `NUMÉRO RCCM : ${rccmNumber}`, width / 2, height - 211, fontBold, 13, rgb(0.04, 0.24, 0.15));

    let y = height - 258;
    const rccmRows: [string, string][] = [
      ['Dénomination sociale :', denomination],
      ['Forme juridique :', forme.full],
      ['Capital social déclaré :', capitalLabel],
      ['Siège social :', app.applicant.address || 'Niamey, République du Niger'],
      ['Dirigeant / Promoteur :', app.applicant.fullName.toUpperCase()],
      ['Pièce d’identité N° :', app.applicant.idNumber || 'Vérifiée au dossier'],
      ['Contact officiel :', `${app.applicant.phone} · ${app.applicant.email}`],
      ['Date d’immatriculation :', issuedDate],
      ['Référence Guichet Unique :', app.referenceCode],
      ['Cadre légal :', forme.ohada],
    ];
    rccmRows.forEach(([label, val], idx) => {
      if (idx % 2 === 0) {
        page.drawRectangle({
          x: 44,
          y: y - 5,
          width: width - 88,
          height: 24,
          color: rgb(0.975, 0.985, 0.978),
        });
      }
      page.drawText(cleanPdfText(label), { x: 56, y, size: 9.2, font, color: rgb(0.32, 0.39, 0.35) });
      page.drawText(cleanPdfText(val).slice(0, 56), { x: 215, y, size: 9.3, font: fontBold, color: rgb(0.04, 0.1, 0.08) });
      y -= 24;
    });

    y -= 14;
    page.drawRectangle({
      x: 44,
      y: y - 64,
      width: width - 88,
      height: 76,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.76, 0.82, 0.78),
      borderWidth: 0.8,
    });
    page.drawText('OBJET SOCIAL / ACTIVITÉ PRINCIPALE DÉCLARÉE', {
      x: 56,
      y: y - 6,
      size: 8.6,
      font: fontBold,
      color: rgb(0.76, 0.29, 0.0),
    });
    let ay = y - 24;
    for (const ln of wrapText(activite, font, 9.6, width - 112)) {
      page.drawText(ln, { x: 56, y: ay, size: 9.6, font, color: rgb(0.1, 0.14, 0.12) });
      ay -= 14;
    }

    drawOfficialSeal(
      page,
      148,
      142,
      40,
      'TRIBUNAL COMMERCE',
      'GREFFE RCCM',
      'RÉP. DU NIGER',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );
    drawCenteredText(page, 'Le Greffier en Chef', 148, 90, fontBold, 8.8);

    drawOfficialSeal(
      page,
      width - 148,
      142,
      40,
      'MAISON ENTREPRISE',
      'GUICHET UNIQUE',
      rccmNumber.slice(-8),
      fontBold,
      rgb(0.055, 0.44, 0.24)
    );
    drawCenteredText(page, `Niamey, le ${issuedDate}`, width - 148, 90, font, 8.4);

    drawVerificationFooter(page, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);

    // -------------------------------------------------------------------------
    // PAGE 2 : ATTESTATION D'IMMATRICULATION FISCALE (NIF — DGI / MEF)
    // -------------------------------------------------------------------------
    const page2 = pdfDoc.addPage([595.28, 841.89]);
    page2.drawRectangle({
      x: 28,
      y: 28,
      width: width - 56,
      height: height - 56,
      borderColor: rgb(0.878, 0.353, 0.0),
      borderWidth: 1.4,
    });
    drawCenteredText(page2, 'RÉPUBLIQUE DU NIGER', 180, height - 56, fontBold, 11);
    drawCenteredText(page2, "MINISTÈRE DE L'ÉCONOMIE ET DES FINANCES", 180, height - 72, fontBold, 8.8, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page2, 'DIRECTION GÉNÉRALE DES IMPÔTS (DGI)', 180, height - 86, fontBold, 9.2, rgb(0.76, 0.29, 0.0));
    drawCenteredText(page2, "Service d'Immatriculation & Guichet Unique", 180, height - 99, font, 7.8, rgb(0.28, 0.34, 0.31));
    if (emblem) {
      page2.drawImage(emblem, { x: width - 118, y: height - 102, width: 64, height: 44, opacity: 0.94 });
    }
    drawTricolorBar(page2, 44, height - 118, width - 88, 3);

    page2.drawRectangle({
      x: 44,
      y: height - 178,
      width: width - 88,
      height: 46,
      color: rgb(0.878, 0.353, 0.0),
    });
    drawCenteredText(page2, "ATTESTATION D'IMMATRICULATION FISCALE (NIF)", width / 2, height - 152, fontBold, 14, rgb(1, 1, 1));
    drawCenteredText(page2, "Numéro d'Identification Fiscale · Page 2 / 3", width / 2, height - 168, font, 8.6, rgb(1, 0.95, 0.85));

    page2.drawRectangle({
      x: 44,
      y: height - 228,
      width: width - 88,
      height: 38,
      color: rgb(1, 0.97, 0.92),
      borderColor: rgb(0.878, 0.353, 0.0),
      borderWidth: 1.1,
    });
    drawCenteredText(page2, `NUMÉRO D'IDENTIFICATION FISCALE : ${nifNumber}`, width / 2, height - 213, fontBold, 13.5, rgb(0.76, 0.29, 0.0));

    let y2 = height - 266;
    const nifRows: [string, string][] = [
      ['Raison sociale / Nom commercial :', denomination],
      ['Forme juridique :', forme.full],
      ['N° RCCM rattaché :', rccmNumber],
      ['Régime fiscal indicatif :', forme.regime],
      ['Représentant légal :', app.applicant.fullName.toUpperCase()],
      ['Adresse fiscale / Siège :', app.applicant.address || 'Niamey, République du Niger'],
      ['Centre des impôts compétent :', 'DGI — Centre fiscal territorial de rattachement'],
      ['Téléphone / E-mail fiscal :', `${app.applicant.phone} · ${app.applicant.email}`],
      ['Date d’attribution :', issuedDate],
      ['Statut du compte fiscal :', 'Actif — Première immatriculation enregistrée'],
    ];
    nifRows.forEach(([label, val], idx) => {
      if (idx % 2 === 0) {
        page2.drawRectangle({
          x: 44,
          y: y2 - 5,
          width: width - 88,
          height: 24,
          color: rgb(0.99, 0.978, 0.96),
        });
      }
      page2.drawText(cleanPdfText(label), { x: 56, y: y2, size: 9.2, font, color: rgb(0.32, 0.39, 0.35) });
      page2.drawText(cleanPdfText(val).slice(0, 52), { x: 230, y: y2, size: 9.3, font: fontBold, color: rgb(0.06, 0.1, 0.08) });
      y2 -= 24;
    });

    y2 -= 22;
    page2.drawRectangle({
      x: 44,
      y: y2 - 80,
      width: width - 88,
      height: 92,
      color: rgb(0.97, 0.985, 0.975),
      borderColor: rgb(0.75, 0.82, 0.78),
      borderWidth: 0.8,
    });
    page2.drawText('OBLIGATIONS DÉCLARATIVES & RAPPELS FISCAUX', {
      x: 56,
      y: y2 - 4,
      size: 8.8,
      font: fontBold,
      color: rgb(0.04, 0.24, 0.15),
    });
    const taxNotes = [
      '• Mentionner obligatoirement le NIF et le RCCM sur toutes factures, devis, bons de commande et contrats.',
      '• Effectuer les déclarations périodiques auprès du centre des impôts territorialement compétent.',
      '• Signaler toute modification (adresse, activité, capital, dirigeant) sous 30 jours au Guichet Unique.',
    ];
    let ty = y2 - 24;
    for (const tn of taxNotes) {
      for (const ln of wrapText(tn, font, 8.9, width - 112)) {
        page2.drawText(ln, { x: 56, y: ty, size: 8.9, font, color: rgb(0.16, 0.2, 0.18) });
        ty -= 13.5;
      }
      ty -= 3;
    }

    drawOfficialSeal(
      page2,
      width - 152,
      142,
      42,
      'MEF / NIGER',
      'DGI — NIF',
      'IMMATRICULATION',
      fontBold,
      rgb(0.76, 0.29, 0.0)
    );
    drawCenteredText(page2, `Délivré le ${issuedDate}`, width - 152, 88, fontBold, 8.5);
    drawCenteredText(page2, 'Direction Générale des Impôts', 148, 130, serifBold, 10, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page2, `Signature numérique · ${params.verificationCode}`, 148, 114, fontItalic, 7.6, rgb(0.35, 0.4, 0.37));

    drawVerificationFooter(page2, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);

    // -------------------------------------------------------------------------
    // PAGE 3 : CERTIFICAT DE CRÉATION & STATUTS SYNTHÉTIQUES (GUICHET UNIQUE)
    // -------------------------------------------------------------------------
    const page3 = pdfDoc.addPage([595.28, 841.89]);
    page3.drawRectangle({
      x: 28,
      y: 28,
      width: width - 56,
      height: height - 56,
      borderColor: rgb(0.043, 0.239, 0.149),
      borderWidth: 1.4,
    });
    drawCenteredText(page3, 'RÉPUBLIQUE DU NIGER', 180, height - 56, fontBold, 11);
    drawCenteredText(page3, "MINISTÈRE DU COMMERCE ET DE L'INDUSTRIE", 180, height - 72, fontBold, 8.6, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page3, "MAISON DE L'ENTREPRISE — GUICHET UNIQUE DE CRÉATION", 180, height - 86, font, 8, rgb(0.28, 0.34, 0.31));
    if (emblem) {
      page3.drawImage(emblem, { x: width - 118, y: height - 102, width: 64, height: 44, opacity: 0.94 });
    }
    drawTricolorBar(page3, 44, height - 114, width - 88, 3);

    drawCenteredText(page3, 'CERTIFICAT DE CRÉATION & STATUTS SYNTHÉTIQUES', width / 2, height - 148, fontBold, 14.5, rgb(0.04, 0.24, 0.15));
    drawCenteredText(page3, `Dossier Guichet Unique Réf. ${app.referenceCode} · Page 3 / 3`, width / 2, height - 165, font, 8.8, rgb(0.76, 0.29, 0.0));

    let y3 = height - 202;
    const articles: { title: string; body: string }[] = [
      {
        title: 'ARTICLE 1 — FORME JURIDIQUE ET DÉNOMINATION',
        body: `Il est constitué, conformément à l'${forme.ohada}, une ${forme.full} dénommée « ${denomination} », régulièrement enregistrée au RCCM sous le N° ${rccmNumber} et identifiée fiscalement sous le NIF N° ${nifNumber}.`,
      },
      {
        title: 'ARTICLE 2 — OBJET SOCIAL',
        body: `La société / entreprise a pour activité principale : ${activite}. Plus généralement, toutes opérations commerciales, financières, mobilières ou immobilières licites s'y rattachant directement ou indirectement.`,
      },
      {
        title: 'ARTICLE 3 — SIÈGE SOCIAL ET DURÉE',
        body: `Le siège social est fixé à l'adresse suivante : ${app.applicant.address || 'Niamey, République du Niger'}. Sauf dissolution anticipée ou prorogation légale, la durée de la société est fixée à 99 ans à compter de son immatriculation au RCCM.`,
      },
      {
        title: 'ARTICLE 4 — CAPITAL SOCIAL & DIRECTION',
        body: `Capital social déclaré : ${capitalLabel}. La direction / gérance initiale est assurée par ${app.applicant.fullName.toUpperCase()} (pièce N° ${app.applicant.idNumber || 'vérifiée au dossier'}), dûment habilité(e) à représenter la structure auprès des tiers et de l'administration.`,
      },
      {
        title: 'ARTICLE 5 — FORMALITÉS ACCOMPLIES AU GUICHET UNIQUE',
        body: `Frais acquittés : ${app.payment ? `${app.payment.amountXof.toLocaleString('fr-FR')} FCFA (quittance N° ${app.payment.receiptNumber})` : `${app.feeAmountXof.toLocaleString('fr-FR')} FCFA`}. Nombre de pièces versées au dossier : ${app.documentDeclarations.filter((d) => d.provided).length}.`,
      },
    ];

    for (const art of articles) {
      page3.drawText(cleanPdfText(art.title), { x: 48, y: y3, size: 9.2, font: fontBold, color: rgb(0.04, 0.24, 0.15) });
      y3 -= 15;
      const aLines = wrapText(art.body, serif, 10, width - 96);
      for (const ln of aLines) {
        page3.drawText(ln, { x: 48, y: y3, size: 10, font: serif, color: rgb(0.12, 0.16, 0.14) });
        y3 -= 14.5;
      }
      y3 -= 12;
    }

    // Legal notice box
    page3.drawRectangle({
      x: 48,
      y: 205,
      width: width - 96,
      height: 52,
      color: rgb(0.975, 0.985, 0.978),
      borderColor: rgb(0.75, 0.82, 0.78),
      borderWidth: 0.7,
    });
    page3.drawText('MENTIONS DE VALIDATION INTERMINISTÉRIELLE', {
      x: 60,
      y: 242,
      size: 8.2,
      font: fontBold,
      color: rgb(0.76, 0.29, 0.0),
    });
    const legalFoot = wrapText(
      `Ce certificat synthétique récapitule l'immatriculation validée conjointement par le Ministère du Commerce et de l'Industrie (Guichet Unique), le Ministère de la Justice (RCCM) et le Ministère de l'Économie et des Finances (DGI / NIF). Les statuts complets notariés ou sous seing privé signés demeurent archivés au dossier.`,
      font,
      8.1,
      width - 120
    );
    let ly = 228;
    for (const ln of legalFoot) {
      page3.drawText(ln, { x: 60, y: ly, size: 8.1, font, color: rgb(0.24, 0.3, 0.27) });
      ly -= 11;
    }

    drawOfficialSeal(
      page3,
      width / 2,
      138,
      40,
      'GUICHET UNIQUE',
      'CERTIFIÉ',
      'NIGER / MCI',
      fontBold,
      rgb(0.055, 0.44, 0.24)
    );
    drawCenteredText(page3, `Signé par : ${cleanPdfText(params.issuedByName)}`, 148, 128, fontItalic, 8.2, rgb(0.28, 0.34, 0.31));
    drawCenteredText(page3, `Niamey, le ${issuedDate}`, width - 148, 128, fontBold, 8.6);

    drawVerificationFooter(page3, width, params.verificationCode, app.referenceCode, params.issuedAt, font, fontBold);
  }

  return await pdfDoc.save();
}

/**
 * Generates an official sovereign multi-page A4 PDF for a published public
 * government act (Décret, Arrêté, Circulaire, Guide, Rapport, Formulaire, Note).
 */
export async function generateGovActPdf(doc: GovDocument): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(cleanPdfText(`${doc.docType} — ${doc.title}`));
  pdfDoc.setAuthor(cleanPdfText(doc.ministryName || 'République du Niger — ADS GOV360'));
  pdfDoc.setSubject(cleanPdfText(doc.sourceReference || doc.uid));
  pdfDoc.setCreator('ADS GOV360 — République du Niger');
  pdfDoc.setProducer('ADS ONEHUB');

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const emblem = await tryEmbedEmblem(pdfDoc);

  const pageW = 595.28;
  const pageH = 841.89;
  const marginX = 48;
  const contentW = pageW - marginX * 2;
  const bottomLimit = 72;

  const docHash = crypto
    .createHash('sha256')
    .update(`${doc.id}|${doc.uid}|${doc.version}|${doc.publishedAt}|${doc.content}`)
    .digest('hex')
    .toUpperCase()
    .slice(0, 16);

  const accentByType: Record<GovDocument['docType'], [number, number, number]> = {
    Décret: [0.043, 0.239, 0.149], // Vert souverain
    Arrêté: [0.76, 0.29, 0.0], // Orange institutionnel
    Circulaire: [0.055, 0.44, 0.24],
    Guide: [0.043, 0.239, 0.149],
    Rapport: [0.16, 0.25, 0.21],
    Formulaire: [0.76, 0.29, 0.0],
    Note: [0.16, 0.25, 0.21],
  };
  const [ar, ag, ab] = accentByType[doc.docType] || [0.043, 0.239, 0.149];
  const accentColor = rgb(ar, ag, ab);

  const drawFrame = (page: PDFPage, isFirst: boolean) => {
    page.drawRectangle({
      x: 24,
      y: 24,
      width: pageW - 48,
      height: pageH - 48,
      borderColor: rgb(0.8, 0.85, 0.82),
      borderWidth: 0.9,
    });
    if (isFirst) {
      page.drawRectangle({
        x: 28,
        y: 28,
        width: pageW - 56,
        height: pageH - 56,
        borderColor: accentColor,
        borderWidth: 1.1,
      });
    } else {
      drawTricolorBar(page, marginX, pageH - 40, contentW, 2.5);
      page.drawText(cleanPdfText(`${doc.docType.toUpperCase()} · ${doc.uid} — ${doc.title}`).slice(0, 88), {
        x: marginX,
        y: pageH - 56,
        size: 7.5,
        font: fontBold,
        color: rgb(0.28, 0.36, 0.32),
      });
      page.drawLine({
        start: { x: marginX, y: pageH - 62 },
        end: { x: pageW - marginX, y: pageH - 62 },
        thickness: 0.5,
        color: rgb(0.78, 0.83, 0.8),
      });
    }
  };

  // --- PAGE 1 : OFFICIAL JOURNAL HEADER ---
  let page = pdfDoc.addPage([pageW, pageH]);
  drawFrame(page, true);

  // Subtle watermark
  page.drawText('OFFICIEL · PUBLIC', {
    x: 138,
    y: 350,
    size: 46,
    font: fontBold,
    color: rgb(0.05, 0.25, 0.15),
    opacity: 0.035,
    rotate: degrees(34),
  });

  drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', 182, pageH - 58, fontBold, 11.2, rgb(0.04, 0.14, 0.09));
  drawCenteredText(page, 'FRATERNITÉ - TRAVAIL - PROGRÈS', 182, pageH - 72, font, 7.6, rgb(0.32, 0.39, 0.35));
  const minLines = wrapText(doc.ministryName.toUpperCase(), fontBold, 7.6, 260);
  let my = pageH - 90;
  for (const ml of minLines.slice(0, 2)) {
    drawCenteredText(page, ml, 182, my, fontBold, 7.6, rgb(0.043, 0.239, 0.149));
    my -= 11;
  }

  if (emblem) {
    page.drawImage(emblem, { x: pageW - 122, y: pageH - 104, width: 68, height: 46, opacity: 0.95 });
  }
  drawCenteredText(page, 'JOURNAL OFFICIEL NUMÉRIQUE', pageW - 88, pageH - 114, fontBold, 5.5, rgb(0.76, 0.29, 0.0));

  drawTricolorBar(page, marginX, pageH - 124, contentW, 3.2);

  // Act type banner
  const bannerY = pageH - 170;
  page.drawRectangle({
    x: marginX,
    y: bannerY,
    width: contentW,
    height: 36,
    color: accentColor,
  });
  drawCenteredText(
    page,
    `${doc.docType.toUpperCase()} OFFICIEL · DIFFUSION PUBLIQUE`,
    pageW / 2,
    bannerY + 13,
    fontBold,
    11.5,
    rgb(1, 1, 1)
  );

  // Title
  let y = bannerY - 30;
  const titleLines = wrapText(doc.title, serifBold, 16.5, contentW);
  for (const tl of titleLines) {
    drawCenteredText(page, tl, pageW / 2, y, serifBold, 16.5, rgb(0.04, 0.16, 0.1));
    y -= 21;
  }

  // Source reference line
  y -= 4;
  drawCenteredText(
    page,
    doc.sourceReference || `Référence institutionnelle : ${doc.uid}`,
    pageW / 2,
    y,
    fontItalic,
    9.2,
    rgb(0.32, 0.4, 0.36)
  );
  y -= 20;

  // Metadata card
  const metaRows: [string, string][] = [
    ['Identifiant unique :', doc.uid],
    ['Nature de l’acte :', doc.docType],
    ['Ministère émetteur :', doc.ministryName],
    ['Version / Publication :', `v${doc.version}  ·  Publié le ${formatDateFrench(doc.publishedAt)}`],
    ['Dernière mise à jour :', formatDateFrench(doc.updatedAt)],
    ['Validation :', doc.validatedBy ? `${doc.validatedBy} (Publié)` : 'Publié officiellement'],
  ];
  const metaH = metaRows.length * 16 + 16;
  page.drawRectangle({
    x: marginX,
    y: y - metaH,
    width: contentW,
    height: metaH,
    color: rgb(0.968, 0.98, 0.972),
    borderColor: rgb(0.78, 0.84, 0.8),
    borderWidth: 0.7,
  });
  let metaY = y - 15;
  for (const [label, value] of metaRows) {
    page.drawText(cleanPdfText(label), { x: marginX + 12, y: metaY, size: 8.2, font, color: rgb(0.32, 0.4, 0.36) });
    page.drawText(cleanPdfText(value).slice(0, 74), {
      x: marginX + 132,
      y: metaY,
      size: 8.5,
      font: fontBold,
      color: rgb(0.04, 0.14, 0.09),
    });
    metaY -= 16;
  }
  y -= metaH + 18;

  // Summary callout
  if (doc.summary) {
    const sumLines = wrapText(doc.summary, fontItalic, 9.6, contentW - 28);
    const sumH = sumLines.length * 13.5 + 28;
    page.drawRectangle({
      x: marginX,
      y: y - sumH,
      width: contentW,
      height: sumH,
      color: rgb(1, 0.978, 0.945),
      borderColor: rgb(0.878, 0.353, 0.0),
      borderWidth: 0.8,
    });
    page.drawText('OBJET / SYNTHÈSE OFFICIELLE', {
      x: marginX + 12,
      y: y - 14,
      size: 7.4,
      font: fontBold,
      color: rgb(0.76, 0.29, 0.0),
    });
    let sy = y - 28;
    for (const sl of sumLines) {
      page.drawText(sl, { x: marginX + 12, y: sy, size: 9.6, font: fontItalic, color: rgb(0.18, 0.16, 0.12) });
      sy -= 13.5;
    }
    y -= sumH + 22;
  }

  // Body content section header
  const ensureSpace = (needed: number) => {
    if (y - needed < bottomLimit) {
      page = pdfDoc.addPage([pageW, pageH]);
      drawFrame(page, false);
      y = pageH - 84;
    }
  };

  ensureSpace(40);
  page.drawText('TEXTE INTÉGRAL DE L’ACTE', {
    x: marginX,
    y,
    size: 9.2,
    font: fontBold,
    color: accentColor,
  });
  page.drawLine({
    start: { x: marginX, y: y - 4 },
    end: { x: pageW - marginX, y: y - 4 },
    thickness: 0.8,
    color: accentColor,
  });
  y -= 20;

  // Render full body preserving paragraphs & article headings
  const rawParagraphs = String(doc.content || '')
    .replace(/\r\n/g, '\n')
    .split(/\n+/);

  for (const rawPara of rawParagraphs) {
    const trimmed = rawPara.trim();
    if (!trimmed) {
      y -= 8;
      continue;
    }
    const isHeading = /^(article|chapitre|titre|section|vu\s|considérant|décrète|arrête|annexe)\b/i.test(trimmed);
    const activeFont = isHeading && trimmed.length < 95 ? serifBold : serif;
    const fontSize = isHeading && trimmed.length < 95 ? 11.2 : 10.6;
    const lineHeight = isHeading && trimmed.length < 95 ? 16 : 15.5;
    const isBullet = /^[-•*]\s+/.test(trimmed);
    const xOffset = isBullet ? 12 : 0;
    const lines = wrapText(trimmed, activeFont, fontSize, contentW - xOffset);

    ensureSpace(Math.min(lines.length, 3) * lineHeight + 6);
    for (const ln of lines) {
      ensureSpace(lineHeight);
      page.drawText(ln, {
        x: marginX + xOffset,
        y,
        size: fontSize,
        font: activeFont,
        color: rgb(0.08, 0.12, 0.1),
      });
      y -= lineHeight;
    }
    y -= 6;
  }

  // Official seal & signature block on final page
  ensureSpace(125);
  y -= 18;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageW - marginX, y },
    thickness: 0.5,
    color: rgb(0.78, 0.83, 0.8),
  });
  y -= 58;

  drawOfficialSeal(
    page,
    marginX + 68,
    y + 4,
    38,
    'RÉPUBLIQUE DU NIGER',
    'OFFICIEL',
    doc.docType.toUpperCase().slice(0, 14),
    fontBold,
    accentColor
  );

  const rightCx = pageW - marginX - 115;
  drawCenteredText(
    page,
    `Publié le ${formatDateFrench(doc.publishedAt)}`,
    rightCx,
    y + 22,
    fontBold,
    9,
    rgb(0.04, 0.14, 0.09)
  );
  drawCenteredText(
    page,
    doc.validatedBy || doc.authorName || 'Autorité compétente',
    rightCx,
    y + 6,
    fontItalic,
    9,
    rgb(0.24, 0.32, 0.28)
  );
  drawCenteredText(
    page,
    `Empreinte SHA-256 : ${docHash}`,
    rightCx,
    y - 12,
    font,
    7.4,
    rgb(0.42, 0.49, 0.45)
  );

  // Add consistent footers with Page X / N across every page
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const fy = 34;
    drawTricolorBar(p, marginX, fy + 12, contentW, 2);
    p.drawText(
      cleanPdfText(`ADS GOV360 · Document officiel public (${doc.uid}) · Empreinte : ${docHash}`),
      { x: marginX, y: fy, size: 7, font, color: rgb(0.35, 0.42, 0.38) }
    );
    const pgLabel = `Page ${idx + 1} / ${totalPages}`;
    const pgW = fontBold.widthOfTextAtSize(pgLabel, 7.2);
    p.drawText(pgLabel, {
      x: pageW - marginX - pgW,
      y: fy,
      size: 7.2,
      font: fontBold,
      color: rgb(0.043, 0.239, 0.149),
    });
  });

  return await pdfDoc.save();
}

