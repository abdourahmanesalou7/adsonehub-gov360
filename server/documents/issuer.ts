import crypto from 'crypto';
import type {
  ActiveSessionContext,
  CitizenApplication,
  IssuedDocumentTemplate,
  IssuedDocumentVerificationResult,
  IssuedOfficialDocument,
} from '../../src/types/domain.ts';
import { generateOfficialDocumentPdf } from './pdfGenerator.ts';
import { readIssuedPdf, saveIssuedPdf, signIssuedDocument } from './storage.ts';
import { sendIssuedDocumentEmail } from './mailer.ts';

export const TEMPLATE_META: Record<
  IssuedDocumentTemplate,
  { title: string; filePrefix: string; numberPrefix: string }
> = {
  acte_naissance: {
    title: "Extrait d'Acte de Naissance (Volet 3)",
    filePrefix: 'acte-naissance',
    numberPrefix: 'AN',
  },
  casier_judiciaire: {
    title: 'Bulletin N° 3 du Casier Judiciaire',
    filePrefix: 'casier-judiciaire-b3',
    numberPrefix: 'CJ',
  },
  certificat_nationalite: {
    title: 'Certificat de Nationalité Nigérienne',
    filePrefix: 'certificat-nationalite',
    numberPrefix: 'CN',
  },
  attestation_bac: {
    title: "Diplôme de Bachelier de l'Enseignement du Second Degré (OBEECS)",
    filePrefix: 'diplome-bachelier-obeecs',
    numberPrefix: 'OBEECS',
  },
  convocation_passeport: {
    title: 'Avis de disponibilité — Passeport biométrique',
    filePrefix: 'avis-disponibilite-passeport',
    numberPrefix: 'PASS',
  },
  creation_entreprise: {
    title: "Pack officiel de création d'entreprise (RCCM, NIF & Certificat)",
    filePrefix: 'dossier-creation-entreprise',
    numberPrefix: 'RCCM',
  },
};

export function resolveTemplateForApplicationType(typeId: string): IssuedDocumentTemplate | null {
  switch (typeId) {
    case 'app-acte-naissance':
      return 'acte_naissance';
    case 'app-casier-judiciaire':
      return 'casier_judiciaire';
    case 'app-certificat-nationalite':
      return 'certificat_nationalite';
    case 'app-attestation-bac':
      return 'attestation_bac';
    case 'app-passeport-nouveau':
    case 'app-passeport-renouvellement':
    case 'app-passeport-consulaire':
      return 'convocation_passeport';
    case 'app-creation-entreprise':
      return 'creation_entreprise';
    default:
      return null;
  }
}

function nowTimestamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function generateDocumentNumber(template: IssuedDocumentTemplate, application: CitizenApplication): string {
  const year = new Date().getFullYear();
  const c = application.criteriaAnswers || {};
  if (template === 'acte_naissance' && typeof c.numeroRegistre === 'string' && c.numeroRegistre.trim()) {
    return c.numeroRegistre.trim().slice(0, 32);
  }
  if (template === 'attestation_bac' && typeof c.numeroAttestation === 'string' && c.numeroAttestation.trim()) {
    return c.numeroAttestation.trim().slice(0, 32);
  }
  if (template === 'creation_entreprise') {
    const forme = String(c.formeJuridique || 'sarl').toLowerCase();
    const regLetter = forme === 'ei' ? 'A' : 'B';
    const seq = crypto.randomInt(1000, 9999);
    return `NE-NIA-${year}-${regLetter}-${seq}`;
  }
  if (template === 'convocation_passeport') {
    const seq = crypto.randomInt(10000, 99999);
    return `DST-MAEC-${year}-${seq}`;
  }
  const seq = crypto.randomInt(1000, 99999);
  return `${String(seq).padStart(5, '0')}/${year}`;
}

export interface DocumentSignatoryInput {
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
  signatorySlot?: 'minister' | 'director' | 'prosecutor';
}

export async function generateAndIssueOfficialDocument(params: {
  application: CitizenApplication;
  ctx: ActiveSessionContext;
  sendEmail?: boolean;
  overrideRecipient?: string;
  signatory?: DocumentSignatoryInput;
}): Promise<IssuedOfficialDocument> {
  const template = resolveTemplateForApplicationType(params.application.typeId);
  if (!template) {
    throw new Error(
      'Ce type de démarche ne dispose pas encore d’un gabarit PDF officiel automatisé.'
    );
  }

  const meta = TEMPLATE_META[template];
  const issuedAt = nowTimestamp();
  const documentNumber =
    params.application.issuedDocument?.documentNumber ||
    generateDocumentNumber(template, params.application);

  const isCasier = template === 'casier_judiciaire';
  const signatory = params.signatory || (isCasier
    ? {
        directorName:
          params.application.ministerSignature?.signatorySlot === 'director'
            ? params.application.ministerSignature.ministerName
            : undefined,
        directorTitle:
          params.application.ministerSignature?.signatorySlot === 'director'
            ? params.application.ministerSignature.ministerTitle
            : 'Le Greffier en Chef',
        directorSignatureDataUrl:
          params.application.ministerSignature?.signatorySlot === 'director'
            ? params.application.ministerSignature.signatureDataUrl
            : undefined,
        prosecutorName: params.application.ministerSignature?.coSignatoryName,
        prosecutorTitle:
          params.application.ministerSignature?.coSignatoryTitle ||
          'Le Procureur de la République',
        prosecutorSignatureDataUrl: params.application.ministerSignature?.coSignatorySignatureDataUrl,
        ministerSignedAt: params.application.ministerSignature?.signedAt,
        signatorySlot: 'director',
      }
    : {
        ministerName: params.application.ministerSignature?.ministerName,
        ministerTitle: params.application.ministerSignature?.ministerTitle,
        ministerSignatureDataUrl: params.application.ministerSignature?.signatureDataUrl,
        ministerSignedAt: params.application.ministerSignature?.signedAt,
      });

  // First build a provisional verification code from deterministic seed so footer matches stored code
  const provisionalHash = crypto
    .createHash('sha256')
    .update(`${params.application.referenceCode}|${documentNumber}|${issuedAt}`)
    .digest('hex');
  const tempCode = `DOC-${provisionalHash.slice(0, 4).toUpperCase()}-${provisionalHash.slice(4, 8).toUpperCase()}`;

  const pdfBytes = await generateOfficialDocumentPdf({
    application: params.application,
    template,
    documentNumber,
    verificationCode: tempCode,
    issuedAt,
    issuedByName: params.ctx.userName,
    signatory,
  });

  const saved = saveIssuedPdf({
    applicationId: params.application.id,
    template,
    bytes: pdfBytes,
  });

  // Compute HMAC-SHA256 signature binding the real PDF bytes SHA-256
  const signed = signIssuedDocument({
    documentNumber,
    template,
    referenceCode: params.application.referenceCode,
    sha256: saved.sha256,
    issuedAt,
  });

  // Re-render final PDF with the exact signed verificationCode if different
  const finalBytes = await generateOfficialDocumentPdf({
    application: params.application,
    template,
    documentNumber,
    verificationCode: signed.verificationCode,
    issuedAt,
    issuedByName: params.ctx.userName,
    signatory,
  });
  const finalSaved = saveIssuedPdf({
    applicationId: params.application.id,
    template,
    bytes: finalBytes,
  });
  const finalSignature = signIssuedDocument({
    documentNumber,
    template,
    referenceCode: params.application.referenceCode,
    sha256: finalSaved.sha256,
    issuedAt,
  });

  const safeRef = params.application.referenceCode.replace(/[^a-zA-Z0-9-]/g, '');
  const issued: IssuedOfficialDocument = {
    id: `doc-iss-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    documentNumber,
    template,
    title: meta.title,
    fileName: `${meta.filePrefix}-${safeRef}.pdf`,
    storageKey: finalSaved.storageKey,
    sha256: finalSaved.sha256,
    verificationCode: signed.verificationCode,
    signatureHash: finalSignature.signatureHash,
    issuedAt,
    issuedByName: params.ctx.userName,
    issuedByRole: params.ctx.role,
    ministryId: params.application.ministryId,
    ministryName: params.application.ministryName,
    competentService: params.application.competentService,
    ministerName: isCasier ? undefined : signatory.ministerName,
    ministerTitle: isCasier ? undefined : signatory.ministerTitle,
    ministerSignatureDataUrl: isCasier ? undefined : signatory.ministerSignatureDataUrl,
    ministerSignedAt: signatory.ministerSignedAt || issuedAt,
    directorName: signatory.directorName,
    directorTitle: signatory.directorTitle,
    directorSignatureDataUrl: signatory.directorSignatureDataUrl,
    prosecutorName: signatory.prosecutorName,
    prosecutorTitle: signatory.prosecutorTitle,
    prosecutorSignatureDataUrl: signatory.prosecutorSignatureDataUrl,
    signatorySlot: signatory.signatorySlot || (isCasier ? 'director' : 'minister'),
    emailStatus: 'en_attente_smtp',
  };

  if (params.sendEmail !== false) {
    const emailResult = await sendIssuedDocumentEmail({
      application: params.application,
      issued,
      pdfBuffer: Buffer.from(finalBytes),
      overrideRecipient: params.overrideRecipient,
    });
    issued.emailStatus = emailResult.status;
    issued.emailSentTo = emailResult.recipient;
    issued.emailSentAt = emailResult.sentAt;
    issued.emailMessageId = emailResult.messageId;
    issued.emailError = emailResult.error;
  }

  return issued;
}

export async function dispatchIssuedDocumentEmail(params: {
  application: CitizenApplication;
  overrideRecipient?: string;
}): Promise<IssuedOfficialDocument> {
  const issued = params.application.issuedDocument;
  if (!issued) {
    throw new Error('Aucun document officiel PDF n’a encore été généré pour ce dossier.');
  }
  const pdfBuffer = readIssuedPdf(issued.storageKey);
  if (!pdfBuffer) {
    throw new Error('Le fichier PDF généré est introuvable sur le serveur. Veuillez le régénérer.');
  }
  const emailResult = await sendIssuedDocumentEmail({
    application: params.application,
    issued,
    pdfBuffer,
    overrideRecipient: params.overrideRecipient,
  });
  issued.emailStatus = emailResult.status;
  issued.emailSentTo = emailResult.recipient;
  issued.emailSentAt = emailResult.sentAt;
  issued.emailMessageId = emailResult.messageId;
  issued.emailError = emailResult.error;
  return issued;
}

export function buildHolderInitials(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '—';
  return parts.map((p) => `${p[0].toUpperCase()}.`).join(' ');
}

export function verifyIssuedDocumentRecord(
  applications: CitizenApplication[],
  verificationCode: string
): IssuedDocumentVerificationResult {
  const normalized = verificationCode.trim().toUpperCase();
  const match = applications.find(
    (a) => a.issuedDocument?.verificationCode?.toUpperCase() === normalized
  );
  if (!match || !match.issuedDocument) {
    return {
      authentic: false,
      verificationCode: normalized,
      message: 'Aucun document officiel ne correspond à ce code de vérification.',
    };
  }
  const doc = match.issuedDocument;
  return {
    authentic: true,
    verificationCode: doc.verificationCode,
    documentNumber: doc.documentNumber,
    template: doc.template,
    title: doc.title,
    ministryName: doc.ministryName,
    holderInitials: buildHolderInitials(match.applicant.fullName),
    issuedAt: doc.issuedAt,
    sha256Prefix: doc.sha256.slice(0, 16),
    message:
      doc.template === 'casier_judiciaire'
        ? 'Document authentique enregistré et signé numériquement par le Greffier en Chef et visé au Parquet (Procureur de la République).'
        : `Document authentique enregistré et signé numériquement par ${doc.ministryName}.`,
  };
}
