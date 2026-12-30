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
import type { CitizenApplication, IssuedDocumentTemplate } from '../../src/types/domain.ts';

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

export interface GenerateOfficialPdfParams {
  application: CitizenApplication;
  template: IssuedDocumentTemplate;
  documentNumber: string;
  verificationCode: string;
  issuedAt: string;
  issuedByName: string;
}

export async function generateOfficialDocumentPdf(
  params: GenerateOfficialPdfParams
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const emblem = await tryEmbedEmblem(pdfDoc);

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

    // Right Greffier / Officier certification block
    page.drawText('Pour Copie Certifiée Conforme', { x: width - 210, y: y - 24, size: 9, font: fontBold });
    page.drawText(cleanPdfText(`Niamey, le ${issuedParts}`), { x: width - 210, y: y - 38, size: 8.5, font });
    page.drawText("L'OFFICIER D'ÉTAT CIVIL", { x: width - 210, y: y - 55, size: 9, font: fontBold, color: rgb(0.04, 0.24, 0.15) });
    page.drawText(cleanPdfText(`Signé numériquement · N° ${params.documentNumber}`), {
      x: width - 210,
      y: y - 70,
      size: 7.2,
      font: fontItalic,
      color: rgb(0.35, 0.42, 0.38),
    });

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
    page.drawText(tribunal.slice(0, 48), { x: 46, y: height - 83, size: 9.2, font: fontBold });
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

    // Bottom Parquet & Greffier signatures and seals
    const sigY = tableBottom - 44;
    drawCenteredText(page, 'VU AU PARQUET', 145, sigY, fontBold, 10);
    drawCenteredText(page, 'LE PROCUREUR DE LA RÉPUBLIQUE', 145, sigY - 15, fontBold, 8.8);
    drawCenteredText(page, issuedDate, 145, sigY - 29, font, 8.5, rgb(0.06, 0.18, 0.56));
    drawOfficialSeal(
      page,
      145,
      sigY - 82,
      40,
      'RÉPUBLIQUE DU NIGER',
      'LE PROCUREUR',
      'TGI / PARQUET',
      fontBold,
      rgb(0.06, 0.18, 0.56)
    );

    drawCenteredText(page, `Niamey, le ${issuedDate}`, width - 148, sigY, font, 9.5);
    drawCenteredText(page, 'LE GREFFIER EN CHEF', width - 148, sigY - 15, fontBold, 9.5);
    drawCenteredText(page, cleanPdfText(params.issuedByName), width - 148, sigY - 29, fontItalic, 8.2, rgb(0.3, 0.35, 0.33));
    drawOfficialSeal(
      page,
      width - 148,
      sigY - 82,
      40,
      'RÉPUBLIQUE DU NIGER',
      'GREFFIER EN CHEF',
      'MINISTÈRE JUSTICE',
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
  } else {
    // -------------------------------------------------------------------------
    // TEMPLATE 4 : ATTESTATION DE BACCALAURÉAT (OFFICE DU BACCALAURÉAT DU NIGER)
    // -------------------------------------------------------------------------
    const numAtt = cleanPdfText(c.numeroAttestation || params.documentNumber);
    const serie = cleanPdfText(c.serie || 'D').toUpperCase();
    const mention = cleanPdfText(c.mention || 'Passable');
    const delibDate = formatDateSlash(String(c.dateDeliberation || params.issuedAt.slice(0, 10)));
    const juryCentre = cleanPdfText(c.juryCentre || 'Jury National — Niamey');
    const president = cleanPdfText(c.presidentJury || params.issuedByName || 'Le Président du Jury');
    const issuedDate = formatDateSlash(params.issuedAt.slice(0, 10));

    // Warm yellow-gold parchment frame inspired by authentic OBN attestation
    page.drawRectangle({
      x: 24,
      y: 28,
      width: width - 48,
      height: height - 56,
      color: rgb(0.996, 0.968, 0.72),
    });
    // Outer ornate gold/olive borders
    page.drawRectangle({
      x: 34,
      y: 38,
      width: width - 68,
      height: height - 76,
      borderColor: rgb(0.74, 0.56, 0.08),
      borderWidth: 3,
    });
    page.drawRectangle({
      x: 44,
      y: 48,
      width: width - 88,
      height: height - 96,
      borderColor: rgb(0.055, 0.44, 0.24),
      borderWidth: 1.2,
    });
    // Inner parchment box
    page.drawRectangle({
      x: 56,
      y: 78,
      width: width - 112,
      height: height - 152,
      color: rgb(1, 0.988, 0.85),
      borderColor: rgb(0.82, 0.66, 0.14),
      borderWidth: 1,
    });

    // Subtle decorative corner squares
    const corners = [
      [34, 38],
      [width - 44, 38],
      [34, height - 48],
      [width - 44, height - 48],
    ];
    for (const [cx, cy] of corners) {
      page.drawRectangle({ x: cx, y: cy, width: 10, height: 10, color: rgb(0.74, 0.56, 0.08) });
    }

    // Center watermark emblem
    if (emblem) {
      page.drawImage(emblem, {
        x: width / 2 - 120,
        y: height / 2 - 105,
        width: 240,
        height: 160,
        opacity: 0.14,
      });
    }

    // Number box top-left
    page.drawRectangle({
      x: 78,
      y: height - 134,
      width: 122,
      height: 30,
      color: rgb(1, 1, 0.95),
      borderColor: rgb(0.18, 0.2, 0.16),
      borderWidth: 1.1,
    });
    drawCenteredText(page, `N° ${numAtt}`, 139, height - 123, fontBold, 12.5, rgb(0.06, 0.14, 0.1));

    // OBN Header
    drawCenteredText(page, 'RÉPUBLIQUE DU NIGER', width / 2, height - 106, fontBold, 10, rgb(0.055, 0.44, 0.24));
    drawCenteredText(
      page,
      'OFFICE DU BACCALAURÉAT DU NIGER',
      width / 2,
      height - 158,
      fontBold,
      19.5,
      rgb(0.84, 0.52, 0.04)
    );

    // Circular OBN Seal badge
    drawOfficialSeal(
      page,
      width / 2,
      height - 208,
      32,
      'BACCALAURÉAT',
      'OBN',
      'NIGER',
      fontBold,
      rgb(0.055, 0.44, 0.24)
    );

    drawCenteredText(
      page,
      'BACCALAURÉAT',
      width / 2,
      height - 266,
      fontBold,
      18,
      rgb(0.76, 0.44, 0.02)
    );
    drawCenteredText(
      page,
      "DE L'ENSEIGNEMENT SECONDAIRE",
      width / 2,
      height - 288,
      fontBold,
      14.5,
      rgb(0.76, 0.44, 0.02)
    );
    drawCenteredText(page, 'Le Président du Jury', width / 2, height - 318, serifBold, 12.5, rgb(0.32, 0.24, 0.05));

    // Vertical ATTESTATION banner on right
    page.drawText('A T T E S T A T I O N', {
      x: width - 82,
      y: 230,
      size: 20,
      font: fontBold,
      color: rgb(0.88, 0.35, 0.04),
      opacity: 0.9,
      rotate: degrees(90),
    });

    // Main certificate lines
    const lx = 84;
    const rx = width - 118;
    let y = height - 370;

    page.drawText('Soussigné, certifie que :', { x: lx, y, size: 12, font: serifBold, color: rgb(0.28, 0.2, 0.04) });
    y -= 36;

    const lineSpecs: { label: string; value: string; suffix?: string }[] = [
      { label: 'M. / Mme :', value: app.applicant.fullName.toUpperCase() },
      { label: 'né(e) le :', value: `${formatDateSlash(app.applicant.birthDate)}   à   ${cleanPdfText(app.applicant.birthPlace || 'Niamey').toUpperCase()}` },
    ];
    for (const sp of lineSpecs) {
      page.drawText(sp.label, { x: lx, y, size: 12, font: serif, color: rgb(0.25, 0.18, 0.04) });
      const lw = serif.widthOfTextAtSize(sp.label, 12) + 10;
      page.drawText(cleanPdfText(sp.value), { x: lx + lw, y, size: 13.5, font: fontBold, color: rgb(0.06, 0.16, 0.42) });
      page.drawLine({
        start: { x: lx + lw - 2, y: y - 4 },
        end: { x: rx, y: y - 4 },
        thickness: 0.6,
        color: rgb(0.55, 0.45, 0.15),
      });
      y -= 34;
    }

    y -= 6;
    drawCenteredText(
      page,
      'a été jugé(e) digne du grade de BACHELIER de',
      width / 2 - 14,
      y,
      serifBold,
      12.5,
      rgb(0.28, 0.2, 0.04)
    );
    y -= 24;
    drawCenteredText(
      page,
      "L'ENSEIGNEMENT SECONDAIRE",
      width / 2 - 14,
      y,
      serifBold,
      13.5,
      rgb(0.28, 0.2, 0.04)
    );
    y -= 40;

    page.drawText(cleanPdfText(`( Série :`), { x: lx, y, size: 12.5, font: serif, color: rgb(0.25, 0.18, 0.04) });
    page.drawText(cleanPdfText(serie), { x: lx + 64, y, size: 15, font: fontBold, color: rgb(0.06, 0.16, 0.42) });
    page.drawText(cleanPdfText(')'), { x: rx - 10, y, size: 12.5, font: serif });
    page.drawLine({ start: { x: lx + 56, y: y - 4 }, end: { x: rx - 16, y: y - 4 }, thickness: 0.6, color: rgb(0.55, 0.45, 0.15) });

    y -= 38;
    page.drawText('le :', { x: lx, y, size: 12.5, font: serif, color: rgb(0.25, 0.18, 0.04) });
    page.drawText(delibDate, { x: lx + 28, y, size: 13.5, font: fontBold, color: rgb(0.06, 0.16, 0.42) });
    page.drawLine({ start: { x: lx + 22, y: y - 4 }, end: { x: lx + 170, y: y - 4 }, thickness: 0.6, color: rgb(0.55, 0.45, 0.15) });

    page.drawText('Mention :', { x: lx + 190, y, size: 12.5, font: serif, color: rgb(0.25, 0.18, 0.04) });
    page.drawText(mention.toUpperCase(), { x: lx + 248, y, size: 13.5, font: fontBold, color: rgb(0.06, 0.16, 0.42) });
    page.drawLine({ start: { x: lx + 244, y: y - 4 }, end: { x: rx, y: y - 4 }, thickness: 0.6, color: rgb(0.55, 0.45, 0.15) });

    y -= 38;
    page.drawText(cleanPdfText(`Fait à ${juryCentre}, le ${issuedDate}`), {
      x: lx + 40,
      y,
      size: 11.5,
      font: serifBold,
      color: rgb(0.18, 0.16, 0.06),
    });

    // Bottom stamp & President signature
    const sy = 165;
    drawOfficialSeal(
      page,
      142,
      sy + 10,
      44,
      'M.E.S.R.I. / OBN',
      juryCentre.slice(0, 14).toUpperCase(),
      'BACCALAURÉAT',
      fontBold,
      rgb(0.06, 0.36, 0.22)
    );

    drawCenteredText(page, 'Le Président du Jury', width - 190, sy + 36, serifBold, 11.5, rgb(0.28, 0.2, 0.04));
    drawCenteredText(page, president, width - 190, sy + 14, fontItalic, 10.5, rgb(0.06, 0.16, 0.42));
    drawCenteredText(
      page,
      `Signature électronique vérifiée · ${params.verificationCode}`,
      width - 190,
      sy - 6,
      font,
      7.2,
      rgb(0.35, 0.32, 0.2)
    );

    // Mandatory OBN footer notice
    drawCenteredText(
      page,
      "Le Diplôme sera délivré ultérieurement à l'impétrant contre remise de la présente attestation.",
      width / 2,
      88,
      fontBold,
      8.2,
      rgb(0.14, 0.16, 0.14)
    );
    drawCenteredText(
      page,
      `Réf. ADS GOV360 : ${app.referenceCode}  ·  Émis le ${params.issuedAt}  ·  Code : ${params.verificationCode}`,
      width / 2,
      58,
      font,
      7.4,
      rgb(0.35, 0.3, 0.18)
    );
  }

  return await pdfDoc.save();
}
