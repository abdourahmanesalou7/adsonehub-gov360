import nodemailer from 'nodemailer';
import type { CitizenApplication, EmailDispatchStatus, IssuedOfficialDocument } from '../../src/types/domain.ts';

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const portRaw = Number(process.env.SMTP_PORT || '587');
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 587;
  const secure =
    String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const fromAddress =
    (process.env.SMTP_FROM || '').trim() ||
    (user ? `ADS GOV360 — République du Niger <${user}>` : 'ADS GOV360 <no-reply@gov360.example>');

  return {
    host,
    port,
    secure,
    user,
    pass,
    fromAddress,
    configured: Boolean(host && user && pass),
  };
}

export function getEmailStatus(): EmailDispatchStatus {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return { configured: false };
  }
  return {
    configured: true,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    fromAddress: cfg.fromAddress,
  };
}

export interface SendIssuedEmailResult {
  sent: boolean;
  status: 'envoye' | 'en_attente_smtp' | 'echec';
  recipient: string;
  sentAt?: string;
  messageId?: string;
  error?: string;
}

export async function sendIssuedDocumentEmail(params: {
  application: CitizenApplication;
  issued: IssuedOfficialDocument;
  pdfBuffer: Buffer;
  overrideRecipient?: string;
}): Promise<SendIssuedEmailResult> {
  const recipient = (params.overrideRecipient || params.application.applicant.email || '').trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return {
      sent: false,
      status: 'echec',
      recipient,
      error: 'Adresse e-mail du destinataire absente ou invalide.',
    };
  }

  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      status: 'en_attente_smtp',
      recipient,
      error:
        'Serveur SMTP non configuré sur le serveur (variables SMTP_HOST, SMTP_USER, SMTP_PASS). Le PDF a bien été généré et archivé dans votre dossier.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    const safeName = escapeHtml(params.application.applicant.fullName);
    const safeTitle = escapeHtml(params.issued.title);
    const safeRef = escapeHtml(params.application.referenceCode);
    const safeDocNo = escapeHtml(params.issued.documentNumber);
    const safeCode = escapeHtml(params.issued.verificationCode);
    const safeMinistry = escapeHtml(params.issued.ministryName);
    const safeService = params.issued.competentService
      ? escapeHtml(params.issued.competentService)
      : '';
    const safeIssuedAt = escapeHtml(params.issued.issuedAt);
    const safeSha = escapeHtml(params.issued.sha256.slice(0, 16));

    const isPassport = params.issued.template === 'convocation_passeport';
    const isCompany = params.issued.template === 'creation_entreprise';
    const emailSubject = isPassport
      ? `[ADS GOV360] Votre passeport est disponible — Réf. ${params.application.referenceCode}`
      : isCompany
      ? `[ADS GOV360] Dossier officiel de création d'entreprise (RCCM & NIF) — Réf. ${params.application.referenceCode}`
      : `[ADS GOV360] ${params.issued.title} — Réf. ${params.application.referenceCode}`;

    const introParagraph = isPassport
      ? "Bonne nouvelle : votre <strong>passeport biométrique</strong> est désormais <strong>disponible au retrait</strong> auprès de votre guichet compétent (DST / poste consulaire MAEC/NE). Vous trouverez en pièce jointe votre <strong>avis officiel de disponibilité et convocation de retrait (PDF)</strong> précisant le lieu et les pièces à présenter."
      : isCompany
      ? "Félicitations : votre dossier de création d'entreprise / société a été validé par le Guichet Unique (Maison de l'Entreprise). Veuillez trouver en pièce jointe votre <strong>pack officiel PDF (3 pages)</strong> comprenant votre <strong>Attestation d'immatriculation RCCM</strong>, votre <strong>Attestation fiscale NIF</strong> et votre <strong>Certificat de création &amp; statuts synthétiques</strong>."
      : "Suite à l'instruction et à la validation de votre dossier administratif par les services habilités, veuillez trouver en pièce jointe votre document officiel généré au format PDF.";

    const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8" /><title>${safeTitle}</title></head>
<body style="margin:0;padding:0;background:#F4F7F5;font-family:Arial,Helvetica,sans-serif;color:#1F2E26;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7F5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #DCE4DF;">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#E05A00 0%,#E05A00 33.3%,#FFFFFF 33.3%,#FFFFFF 66.6%,#0E8A4E 66.6%,#0E8A4E 100%);"></td>
          </tr>
          <tr>
            <td style="padding:24px 28px 16px;border-bottom:1px solid #EEF3F0;">
              <p style="margin:0;font-size:11px;font-weight:bold;letter-spacing:1.2px;color:#0E8A4E;text-transform:uppercase;">République du Niger · ADS GOV360</p>
              <h1 style="margin:6px 0 4px;font-size:20px;color:#0B3D26;font-family:Georgia,serif;">${safeTitle}</h1>
              <p style="margin:0;font-size:12px;color:#5C6F65;">${safeMinistry}${safeService ? ` — ${safeService}` : ''}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:13px;line-height:1.6;">
              <p style="margin:0 0 12px;">Bonjour <strong>${safeName}</strong>,</p>
              <p style="margin:0 0 16px;">${introParagraph}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7FAF8;border:1px solid #DCE4DF;margin:16px 0;">
                <tr><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;color:#5C6F65;">Référence du dossier</td><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;font-weight:bold;color:#0B3D26;font-family:monospace;" align="right">${safeRef}</td></tr>
                <tr><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;color:#5C6F65;">${isCompany ? 'N° RCCM attribué' : 'N° du document'}</td><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;font-weight:bold;color:#0B3D26;font-family:monospace;" align="right">${safeDocNo}</td></tr>
                <tr><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;color:#5C6F65;">Code d'authenticité</td><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;font-weight:bold;color:#C24A00;font-family:monospace;" align="right">${safeCode}</td></tr>
                <tr><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;color:#5C6F65;">Date d'émission</td><td style="padding:10px 14px;border-bottom:1px solid #EEF3F0;font-size:12px;color:#0B3D26;font-family:monospace;" align="right">${safeIssuedAt}</td></tr>
                <tr><td style="padding:10px 14px;font-size:12px;color:#5C6F65;">Empreinte SHA-256</td><td style="padding:10px 14px;font-size:11px;color:#41544A;font-family:monospace;" align="right">${safeSha}…</td></tr>
              </table>
              <p style="margin:16px 0 0;font-size:12px;color:#41544A;">Conservez le code <strong>${safeCode}</strong> pour vérifier l'authenticité du document à tout moment sur le portail ADS GOV360 (rubrique <em>Suivi &amp; Vérification</em>).</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#F7FAF8;border-top:1px solid #DCE4DF;font-size:11px;color:#5C6F65;">
              <p style="margin:0;">Plateforme numérique d'administration publique <strong>ADS GOV360</strong> — Conçue par ADS ONEHUB. Ce message est envoyé automatiquement, merci de ne pas y répondre.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = [
      `République du Niger — ADS GOV360`,
      `${params.issued.title}`,
      `${params.issued.ministryName}`,
      ``,
      `Bonjour ${params.application.applicant.fullName},`,
      isPassport
        ? `Votre passeport biométrique est disponible au retrait. Consultez votre convocation PDF en pièce jointe.`
        : isCompany
        ? `Votre dossier officiel de création d'entreprise (RCCM, NIF et Certificat de création) est prêt et joint en PDF (3 pages).`
        : `Suite à la validation de votre dossier ${params.application.referenceCode}, veuillez trouver votre document officiel en pièce jointe.`,
      ``,
      `Référence dossier : ${params.application.referenceCode}`,
      `${isCompany ? 'N° RCCM' : 'N° du document'} : ${params.issued.documentNumber}`,
      `Code d'authenticité : ${params.issued.verificationCode}`,
      `Date d'émission : ${params.issued.issuedAt}`,
      `Empreinte SHA-256 : ${params.issued.sha256.slice(0, 16)}...`,
    ].join('\n');

    const info = await transporter.sendMail({
      from: cfg.fromAddress,
      to: recipient,
      subject: emailSubject,
      text,
      html,
      attachments: [
        {
          filename: params.issued.fileName,
          content: params.pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    return {
      sent: true,
      status: 'envoye',
      recipient,
      sentAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      messageId: info.messageId,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Erreur de transmission SMTP.';
    // Strip potential secrets/auth strings
    const safeMsg = rawMsg.length > 180 ? `${rawMsg.slice(0, 180)}…` : rawMsg;
    return {
      sent: false,
      status: 'echec',
      recipient,
      error: `Échec de l’envoi SMTP : ${safeMsg}`,
    };
  }
}
