import type {
  ApplicationType,
  CitizenApplication,
  IssuanceWorkflowStepState,
  IssuanceWorkflowStepTemplate,
  Ministry,
} from '../../src/types/domain.ts';

export interface MinistrySignatorySeed {
  ministerName: string;
  ministerTitle: string;
  directorName?: string;
  directorTitle?: string;
  prosecutorName?: string;
  prosecutorTitle?: string;
}

export const DEFAULT_MINISTRY_SIGNATORIES: Record<string, MinistrySignatorySeed> = {
  'min-edu': {
    ministerName: 'Pr MAMADOU Saïdou',
    ministerTitle: "Le Ministre de l'ES/R/IT",
    directorName: 'Pr ALHOU Bassirou',
    directorTitle: "Le Directeur Général de l'OBEECS",
  },
  'min-mae': {
    ministerName: 'M. Bakary Yaou Sangaré',
    ministerTitle: "Le Ministre des Affaires Étrangères, de la Coopération et des Nigériens à l'Extérieur",
    directorName: 'Direction des Affaires Consulaires',
    directorTitle: 'Le Directeur des Affaires Consulaires',
  },
  'min-int': {
    ministerName: 'Général de Brigade Mohamed Toumba',
    ministerTitle: "Le Ministre d'État, Ministre de l'Intérieur, de la Sécurité Publique et de l'Administration du Territoire",
    directorName: 'Direction de la Surveillance du Territoire',
    directorTitle: 'Le Directeur de la DST',
  },
  'min-jus': {
    ministerName: 'M. Alio Daouda',
    ministerTitle: 'Le Garde des Sceaux, Ministre de la Justice et des Droits Humains',
    directorName: 'Greffe en Chef — TGI Hors Classe de Niamey',
    directorTitle: 'Le Greffier en Chef',
    prosecutorName: 'Parquet du TGI Hors Classe de Niamey',
    prosecutorTitle: 'Le Procureur de la République',
  },
  'min-fp': {
    ministerName: 'Mme Aïssatou Abdoulaye Tondi',
    ministerTitle: "La Ministre de la Fonction Publique, du Travail et de l'Emploi",
  },
  'min-fin': {
    ministerName: 'M. Ahmat Jidoud',
    ministerTitle: "Le Ministre Délégué chargé des Finances",
  },
  'min-com': {
    ministerName: 'M. Seydou Asman',
    ministerTitle: "Le Ministre du Commerce et de l'Industrie",
    directorName: "Maison de l'Entreprise (GUFE)",
    directorTitle: 'Le Directeur Général du Guichet Unique',
  },
  'min-san': {
    ministerName: 'Médecin Colonel-Major Garba Hakimi',
    ministerTitle: "Le Ministre de la Santé Publique, de la Population et des Affaires Sociales",
  },
  'min-urb': {
    ministerName: 'M. Abdoulaye Moumouni',
    ministerTitle: "Le Ministre de l'Urbanisme et de l'Habitat",
  },
};

export const DEFAULT_WORKFLOW_TEMPLATES: Record<string, IssuanceWorkflowStepTemplate[]> = {
  // Passeport ordinaire / renouvellement : MAE → MISP → Direction de la Police → DST → MAE (Signature du Ministre)
  'app-passeport-nouveau': [
    {
      order: 1,
      id: 'pass-step-mae-depot',
      label: 'Réception & recevabilité',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: "Ministère des Affaires Étrangères",
      roleDescription: 'Enregistrement du dossier, contrôle des pièces civiles et transmission interministérielle.',
    },
    {
      order: 2,
      id: 'pass-step-misp',
      label: 'Enquête administrative',
      ministryId: 'min-int',
      ministryAcronym: 'MISP',
      serviceName: "Ministère de l'Intérieur et de la Sécurité Publique",
      roleDescription: 'Vérification de nationalité, de filiation et conformité au registre national.',
    },
    {
      order: 3,
      id: 'pass-step-dpn',
      label: 'Validation Police',
      ministryId: 'min-int',
      ministryAcronym: 'DPN',
      serviceName: 'Direction de la Police Nationale',
      roleDescription: 'Contrôle sécuritaire, absence d’opposition et validation de la fiche biométrique.',
    },
    {
      order: 4,
      id: 'pass-step-dst',
      label: 'Contrôle & production DST',
      ministryId: 'min-int',
      ministryAcronym: 'DST',
      serviceName: 'Direction de la Surveillance du Territoire',
      roleDescription: 'Habilitation finale, personnalisation du passeport biométrique et renvoi pour signature.',
    },
    {
      order: 5,
      id: 'pass-step-mae-sign',
      label: 'Signature du Ministre',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: 'Cabinet du Ministre des Affaires Étrangères',
      roleDescription: 'Apposition de la signature numérique ministérielle et autorisation officielle de délivrance.',
      requiresMinisterSignature: true,
    },
  ],
  'app-passeport-renouvellement': [
    {
      order: 1,
      id: 'passr-step-mae-depot',
      label: 'Contrôle ancien titre',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: 'Ministère des Affaires Étrangères',
      roleDescription: "Réception de la demande de renouvellement et contrôle de l'ancien passeport.",
    },
    {
      order: 2,
      id: 'passr-step-misp',
      label: 'Vérification Intérieur',
      ministryId: 'min-int',
      ministryAcronym: 'MISP',
      serviceName: "Ministère de l'Intérieur et de la Sécurité Publique",
      roleDescription: 'Confirmation administrative des données d’état civil et de résidence.',
    },
    {
      order: 3,
      id: 'passr-step-dpn',
      label: 'Validation Police',
      ministryId: 'min-int',
      ministryAcronym: 'DPN',
      serviceName: 'Direction de la Police Nationale',
      roleDescription: 'Vérification de non-opposition et validation de la reconduction du titre.',
    },
    {
      order: 4,
      id: 'passr-step-dst',
      label: 'Personnalisation DST',
      ministryId: 'min-int',
      ministryAcronym: 'DST',
      serviceName: 'Direction de la Surveillance du Territoire',
      roleDescription: 'Émission du nouveau livret biométrique et transmission au Cabinet.',
    },
    {
      order: 5,
      id: 'passr-step-mae-sign',
      label: 'Signature du Ministre',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: 'Cabinet du Ministre des Affaires Étrangères',
      roleDescription: 'Signature numérique officielle du Ministre avant notification de retrait.',
      requiresMinisterSignature: true,
    },
  ],
  'app-passeport-consulaire': [
    {
      order: 1,
      id: 'passc-step-mae',
      label: 'Recevabilité consulaire',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: "Direction des Affaires Consulaires & Ambassade",
      roleDescription: 'Contrôle du statut diplomatique, de service ou d’inscription consulaire.',
    },
    {
      order: 2,
      id: 'passc-step-misp',
      label: 'Contrôle Intérieur',
      ministryId: 'min-int',
      ministryAcronym: 'MISP',
      serviceName: "Ministère de l'Intérieur",
      roleDescription: 'Validation interministérielle de conformité administrative.',
    },
    {
      order: 3,
      id: 'passc-step-dpn',
      label: 'Validation Police',
      ministryId: 'min-int',
      ministryAcronym: 'DPN',
      serviceName: 'Direction de la Police Nationale',
      roleDescription: 'Vérification réglementaire d’identité et habilitation sécuritaire.',
    },
    {
      order: 4,
      id: 'passc-step-dst',
      label: 'Fabrication DST',
      ministryId: 'min-int',
      ministryAcronym: 'DST',
      serviceName: 'Direction de la Surveillance du Territoire',
      roleDescription: 'Personnalisation sécurisée du titre biométrique.',
    },
    {
      order: 5,
      id: 'passc-step-mae-sign',
      label: 'Signature du Ministre',
      ministryId: 'min-mae',
      ministryAcronym: 'MAEC/NE',
      serviceName: 'Cabinet du Ministre des Affaires Étrangères',
      roleDescription: 'Signature numérique du Ministre et routage vers le poste diplomatique.',
      requiresMinisterSignature: true,
    },
  ],
  // Diplôme du Baccalauréat (MESRIT / OBEECS)
  'app-attestation-bac': [
    {
      order: 1,
      id: 'bac-step-jury',
      label: 'Vérification PV & Jury',
      ministryId: 'min-edu',
      ministryAcronym: 'OBEECS',
      serviceName: "Office du Baccalauréat, des Équivalences et des Examens",
      roleDescription: 'Contrôle de conformité du procès-verbal de délibération, de la série et de la mention.',
    },
    {
      order: 2,
      id: 'bac-step-reg',
      label: 'Enregistrement officiel',
      ministryId: 'min-edu',
      ministryAcronym: 'MESRIT',
      serviceName: 'Service des Archives & Immatriculation des Diplômes',
      roleDescription: "Attribution du numéro national d'enregistrement (ex. 20/08/16782).",
    },
    {
      order: 3,
      id: 'bac-step-dg',
      label: 'Visa du DG OBEECS',
      ministryId: 'min-edu',
      ministryAcronym: 'DG OBEECS',
      serviceName: "Direction Générale de l'OBEECS",
      roleDescription: "Paraphe et validation académique par le Directeur Général de l'OBEECS.",
    },
    {
      order: 4,
      id: 'bac-step-min-sign',
      label: 'Signature du Ministre',
      ministryId: 'min-edu',
      ministryAcronym: 'MESRIT',
      serviceName: "Cabinet du Ministre de l'ES/R/IT",
      roleDescription: 'Signature numérique officielle du Ministre et délivrance du Diplôme de Bachelier.',
      requiresMinisterSignature: true,
    },
  ],
  // Casier judiciaire B3 : signé par le Procureur de la République (Parquet) et le Greffier en Chef (jamais par le Ministre de la Justice)
  'app-casier-judiciaire': [
    {
      order: 1,
      id: 'cj-step-greffe',
      label: 'Réception Greffe TGI',
      ministryId: 'min-jus',
      ministryAcronym: 'TGI',
      serviceName: 'Greffe du Tribunal de Grande Instance',
      roleDescription: "Contrôle d'état civil (acte de naissance ou jugement supplétif) et ouverture du dossier.",
    },
    {
      order: 2,
      id: 'cj-step-dpn',
      label: 'Contrôle central',
      ministryId: 'min-int',
      ministryAcronym: 'DPN / SCCJ',
      serviceName: 'Service Central du Casier Judiciaire',
      roleDescription: 'Consultation du fichier national des condamnations (mention NÉANT ou relevé).',
    },
    {
      order: 3,
      id: 'cj-step-parquet',
      label: 'Visa du Parquet',
      ministryId: 'min-jus',
      ministryAcronym: 'PARQUET / TGI',
      serviceName: 'Parquet du Procureur de la République',
      roleDescription:
        'Vérification de l’identité et apposition du visa « VU AU PARQUET » par le Procureur de la République.',
    },
    {
      order: 4,
      id: 'cj-step-greffier-sign',
      label: 'Signature du Greffier en Chef',
      ministryId: 'min-jus',
      ministryAcronym: 'GREFFE / TGI',
      serviceName: 'Greffe en Chef du Tribunal de Grande Instance',
      roleDescription:
        'Signature numérique certifiée du Greffier en Chef (co-signé avec le Procureur de la République) et délivrance du Bulletin N°3.',
      requiresMinisterSignature: true,
      signatorySlot: 'director',
    },
  ],
  // Certificat de nationalité
  'app-certificat-nationalite': [
    {
      order: 1,
      id: 'cn-step-greffe',
      label: 'Instruction juridique',
      ministryId: 'min-jus',
      ministryAcronym: 'TGI',
      serviceName: 'Greffe du Tribunal de Grande Instance',
      roleDescription: 'Examen des preuves de filiation et des actes d’état civil.',
    },
    {
      order: 2,
      id: 'cn-step-misp',
      label: 'Vérification état civil',
      ministryId: 'min-int',
      ministryAcronym: 'MISP',
      serviceName: "Direction Générale de l'État Civil",
      roleDescription: 'Confirmation d’authenticité des actes de naissance des ascendants.',
    },
    {
      order: 3,
      id: 'cn-step-min-sign',
      label: 'Signature & sceau',
      ministryId: 'min-jus',
      ministryAcronym: 'MJDH',
      serviceName: 'Ministère de la Justice et des Droits Humains',
      roleDescription: 'Apposition de la signature numérique officielle et émission du certificat.',
      requiresMinisterSignature: true,
    },
  ],
  // Extrait d'acte de naissance
  'app-acte-naissance': [
    {
      order: 1,
      id: 'an-step-mairie',
      label: 'Vérification registre',
      ministryId: 'min-int',
      ministryAcronym: 'EC',
      serviceName: "Centre Principal d'État Civil",
      roleDescription: 'Recherche et concordance dans les registres de naissance.',
    },
    {
      order: 2,
      id: 'an-step-misp',
      label: 'Validation tutelle',
      ministryId: 'min-int',
      ministryAcronym: 'DGEC',
      serviceName: "Direction Générale de l'État Civil",
      roleDescription: 'Contrôle qualité et conformité du volet 3.',
    },
    {
      order: 3,
      id: 'an-step-sign',
      label: 'Signature officielle',
      ministryId: 'min-int',
      ministryAcronym: 'MISP',
      serviceName: "Ministère de l'Intérieur",
      roleDescription: 'Certification numérique et mise à disposition du citoyen.',
      requiresMinisterSignature: true,
    },
  ],
  // Création d'entreprise
  'app-creation-entreprise': [
    {
      order: 1,
      id: 'ent-step-gufe',
      label: 'Recevabilité GUFE',
      ministryId: 'min-com',
      ministryAcronym: 'GUFE',
      serviceName: "Maison de l'Entreprise / Guichet Unique",
      roleDescription: 'Contrôle des statuts, dénomination sociale et dossier juridique.',
    },
    {
      order: 2,
      id: 'ent-step-rccm',
      label: 'Immatriculation RCCM',
      ministryId: 'min-jus',
      ministryAcronym: 'MJDH',
      serviceName: 'Greffe Commercial (RCCM)',
      roleDescription: 'Inscription au Registre du Commerce et du Crédit Mobilier.',
    },
    {
      order: 3,
      id: 'ent-step-nif',
      label: 'Attribution NIF',
      ministryId: 'min-fin',
      ministryAcronym: 'DGI / MEF',
      serviceName: 'Direction Générale des Impôts',
      roleDescription: "Génération du Numéro d'Identification Fiscale (NIF).",
    },
    {
      order: 4,
      id: 'ent-step-sign',
      label: 'Signature du Ministre',
      ministryId: 'min-com',
      ministryAcronym: 'MCI',
      serviceName: "Ministère du Commerce et de l'Industrie",
      roleDescription: 'Signature numérique officielle et délivrance du pack RCCM / NIF.',
      requiresMinisterSignature: true,
    },
  ],
};

export function instantiateWorkflowSteps(
  templates: IssuanceWorkflowStepTemplate[]
): IssuanceWorkflowStepState[] {
  const ordered = [...templates].sort((a, b) => a.order - b.order);
  return ordered.map((t, idx) => ({
    ...t,
    order: idx + 1,
    status: idx === 0 ? 'en_cours' : 'en_attente',
  }));
}

export function applyWorkflowAndSignatoryDefaults(data: {
  ministries: Ministry[];
  applicationTypes: ApplicationType[];
  applications: CitizenApplication[];
}): void {
  // 1. Seed default minister/director signatory info only when missing (never overwrite Superadmin edits!)
  for (const m of data.ministries) {
    const seed = DEFAULT_MINISTRY_SIGNATORIES[m.id];
    if (seed) {
      if (!m.ministerName) m.ministerName = seed.ministerName;
      if (!m.ministerTitle) m.ministerTitle = seed.ministerTitle;
      if (!m.directorName && seed.directorName) m.directorName = seed.directorName;
      if (!m.directorTitle && seed.directorTitle) m.directorTitle = seed.directorTitle;
      if (!m.prosecutorName && seed.prosecutorName) m.prosecutorName = seed.prosecutorName;
      if (!m.prosecutorTitle && seed.prosecutorTitle) m.prosecutorTitle = seed.prosecutorTitle;
    }
  }

  // 2. Attach default multi-step issuance circuits to applicationTypes only when missing
  for (const t of data.applicationTypes) {
    const defaultSteps = DEFAULT_WORKFLOW_TEMPLATES[t.id];
    const hasLegacyCasierMinStep =
      t.id === 'app-casier-judiciaire' &&
      Boolean(t.workflowSteps?.some((s) => s.id === 'cj-step-min-sign'));
    if (defaultSteps && (!t.workflowSteps || t.workflowSteps.length === 0 || hasLegacyCasierMinStep)) {
      t.workflowSteps = structuredClone(defaultSteps);
    }
    // Refresh BAC label to authentic Diplôme de Bachelier
    if (t.id === 'app-attestation-bac') {
      t.title = "Diplôme de Bachelier de l'Enseignement du Second Degré (OBEECS)";
      t.shortTitle = 'Diplôme Bac';
      t.competentService =
        "Office du Baccalauréat, des Équivalences et des Examens et Concours du Supérieur (OBEECS)";
      t.pickupLocation =
        "Ministère de l'Enseignement Supérieur, de la Recherche et de l'Innovation Technologique (MESRIT) — PDF officiel signé";
    }
  }

  // 3. Backfill workflowSteps on existing applications that do not yet have them
  //    and migrate legacy Casier Judiciaire B3 step ("cj-step-min-sign") to authentic Parquet + Greffier en Chef circuit
  for (const app of data.applications) {
    const hasLegacyCasierStep =
      app.typeId === 'app-casier-judiciaire' &&
      Boolean(app.workflowSteps?.some((s) => s.id === 'cj-step-min-sign')) &&
      !app.ministerSignature;
    if (hasLegacyCasierStep && app.workflowSteps) {
      const oldSteps = app.workflowSteps;
      const oldGreffe = oldSteps.find((s) => s.id === 'cj-step-greffe');
      const oldDpn = oldSteps.find((s) => s.id === 'cj-step-dpn');
      const upgraded = instantiateWorkflowSteps(DEFAULT_WORKFLOW_TEMPLATES['app-casier-judiciaire']);
      if (oldGreffe) {
        upgraded[0].status = oldGreffe.status;
        upgraded[0].completedAt = oldGreffe.completedAt;
        upgraded[0].actorName = oldGreffe.actorName;
        upgraded[0].actorRole = oldGreffe.actorRole;
        upgraded[0].note = oldGreffe.note;
      }
      if (oldDpn) {
        upgraded[1].status = oldDpn.status;
        upgraded[1].completedAt = oldDpn.completedAt;
        upgraded[1].actorName = oldDpn.actorName;
        upgraded[1].actorRole = oldDpn.actorRole;
        upgraded[1].note = oldDpn.note;
      }
      if (upgraded[1].status === 'valide' && upgraded[2].status === 'en_attente') {
        upgraded[2].status = 'en_cours';
      }
      app.workflowSteps = upgraded;
      continue;
    }

    if (!app.workflowSteps || app.workflowSteps.length === 0) {
      const appType = data.applicationTypes.find((t) => t.id === app.typeId);
      const templates = appType?.workflowSteps || DEFAULT_WORKFLOW_TEMPLATES[app.typeId];
      if (templates && templates.length > 0) {
        const steps = instantiateWorkflowSteps(templates);
        // Sync completed states for already-approved/ready applications
        if (app.status === 'approuvee' || app.status === 'prete_au_retrait') {
          const min = data.ministries.find((m) => m.id === app.ministryId);
          for (const st of steps) {
            st.status = st.requiresMinisterSignature ? 'signe' : 'valide';
            st.completedAt = app.updatedAt;
            if (st.requiresMinisterSignature) {
              if (st.signatorySlot === 'director') {
                st.signedByMinisterName = min?.directorName || 'Greffe en Chef — TGI';
                st.signedByMinisterTitle = min?.directorTitle || 'Le Greffier en Chef';
              } else {
                st.signedByMinisterName = min?.ministerName || 'Ministre compétent';
                st.signedByMinisterTitle = min?.ministerTitle || 'Le Ministre';
              }
            }
          }
        } else if (app.status === 'en_instruction' && steps.length > 1) {
          steps[0].status = 'valide';
          steps[0].completedAt = app.updatedAt;
          steps[1].status = 'en_cours';
        }
        app.workflowSteps = steps;
      }
    }
  }
}

export function isValidSignatureDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!value.startsWith('data:image/')) return false;
  // Explicitly disallow SVG to eliminate XSS risk inside embedded image data URLs
  const match = value.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return false;
  const approxBytes = Math.ceil((match[2].length * 3) / 4);
  return approxBytes > 0 && approxBytes <= 450 * 1024;
}
