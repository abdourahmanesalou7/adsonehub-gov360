import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderLock,
  Printer,
  Save,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationType,
  CitizenApplication,
  IssuedDocumentVerificationResult,
  PaymentMethod,
  ReceiptVerificationResult,
  UploadedDocumentFile,
} from '../../types/domain';
import { APPLICATION_STATUS_META, PAYMENT_METHOD_META } from '../../i18n/locales';
import {
  buildIssuedDocumentUrl,
  createApplication,
  fetchApplications,
  fetchApplicationTypes,
  fetchMinistrySignatories,
  payApplicationDemo,
  reanalyzeApplicationDocument,
  replaceApplicationDocument,
  submitApplicationComplement,
  trackApplicationByCode,
  uploadAndAnalyzeDocument,
  verifyIssuedDocument,
  verifyReceiptOnline,
  type MinistrySignatoryItem,
} from '../../lib/api';
import { DocumentUploadCard, readFileAsBase64 } from './DocumentUploadCard';
import { IssuanceWorkflowStepper } from '../documents/IssuanceWorkflowStepper';
import { BacDiplomaPreview } from '../documents/BacDiplomaPreview';
import { CitizenServicesHub } from './CitizenServicesHub';
import { QrCodeCard } from '../ui/QrCodeCard';

const NIGER_REGIONS = [
  'Niamey',
  'Agadez',
  'Diffa',
  'Dosso',
  'Maradi',
  'Tahoua',
  'Tillabéri',
  'Zinder',
  'Diaspora / Ambassade',
];

const DOMAIN_SHORT_LABELS: Record<string, string> = {
  identite_etat_civil: 'A · Identité & État civil',
  justice_territoire: 'B · Justice & Territoire',
  fiscalite_finances: 'C · Fiscalité & Finances',
  education_superieur: 'D · Éducation & Supérieur',
  commerce_entrepreneuriat: 'E · Commerce & Entreprises',
  foncier_habitat: 'F · Foncier & Urbanisme',
  emploi_social: 'G · Emploi & Protection sociale',
  consulaire_diaspora: 'H · Consulaire & Diaspora',
};

interface DemandesViewProps {
  ctx: ActiveSessionContext;
  initialTypeId?: string | null;
  onConsumeInitialType?: () => void;
}

type DemandesTab = 'nouvelle' | 'mes_demandes' | 'suivi' | 'services_citoyens';

const MY_REFS_KEY = 'gov360_my_application_refs';

function readStoredRefs(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MY_REFS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStoredRef(ref: string): void {
  const current = readStoredRefs();
  const next = [ref, ...current.filter((r) => r !== ref)].slice(0, 30);
  try {
    localStorage.setItem(MY_REFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function makeIdempotencyKey(): string {
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DemandesView({
  ctx,
  initialTypeId = null,
  onConsumeInitialType,
}: DemandesViewProps) {
  const [tab, setTab] = useState<DemandesTab>('nouvelle');
  const [types, setTypes] = useState<ApplicationType[]>([]);
  const [applications, setApplications] = useState<CitizenApplication[]>([]);
  const [ministryFilter, setMinistryFilter] = useState<string>('all');
  const [typeSearch, setTypeSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Selected type & wizard state
  const [selectedType, setSelectedType] = useState<ApplicationType | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [region, setRegion] = useState('Niamey');
  const [honorDeclarationAccepted, setHonorDeclarationAccepted] = useState(false);
  const [dataConsentAccepted, setDataConsentAccepted] = useState(false);
  const [applicant, setApplicant] = useState<CitizenApplication['applicant']>({
    fullName: '',
    birthDate: '',
    birthPlace: '',
    nationality: 'Nigérienne',
    email: '',
    phone: '',
    address: '',
    idNumber: '',
  });
  const [criteria, setCriteria] = useState<Record<string, string | boolean>>({});
  const [docDecl, setDocDecl] = useState<
    Record<
      string,
      { provided: boolean; referenceNumber: string; uploadedFile?: UploadedDocumentFile }
    >
  >({});
  const [uploadingDocs, setUploadingDocs] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  // Payment step state
  const [activeApp, setActiveApp] = useState<CitizenApplication | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('mynita');
  const [payIdentifier, setPayIdentifier] = useState('');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState(makeIdempotencyKey);
  const [paying, setPaying] = useState(false);

  // Detail & Receipt modals
  const [detailApp, setDetailApp] = useState<CitizenApplication | null>(null);
  const [complementText, setComplementText] = useState('');
  const [complementBusy, setComplementBusy] = useState(false);
  const [signatories, setSignatories] = useState<MinistrySignatoryItem[]>([]);
  const [bacPreviewApp, setBacPreviewApp] = useState<Partial<CitizenApplication> | null>(null);

  // Tracking tab
  const [trackCode, setTrackCode] = useState('');
  const [receiptNum, setReceiptNum] = useState('');
  const [receiptVerifCode, setReceiptVerifCode] = useState('');
  const [receiptCheckResult, setReceiptCheckResult] = useState<ReceiptVerificationResult | null>(null);
  const [receiptCheckBusy, setReceiptCheckBusy] = useState(false);
  const [docVerifCode, setDocVerifCode] = useState('');
  const [docVerifResult, setDocVerifResult] = useState<IssuedDocumentVerificationResult | null>(null);
  const [docVerifBusy, setDocVerifBusy] = useState(false);
  const [trackEmail, setTrackEmail] = useState('');
  const [trackResult, setTrackResult] = useState<{
    verifiedOwner: boolean;
    application: Partial<CitizenApplication> & {
      referenceCode: string;
      status: CitizenApplication['status'];
      typeTitle: string;
      ministryName: string;
      feeAmountXof: number;
      currency: 'XOF';
      createdAt: string;
      updatedAt: string;
      timeline: CitizenApplication['timeline'];
    };
  } | null>(null);
  const [trackingBusy, setTrackingBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const refs = readStoredRefs();
      const [tRes, aRes, sRes] = await Promise.allSettled([
        fetchApplicationTypes(),
        fetchApplications(ctx, { refs }),
        fetchMinistrySignatories(ctx),
      ]);
      const errs: string[] = [];
      if (tRes.status === 'fulfilled') {
        setTypes(tRes.value.types);
      } else {
        errs.push(
          tRes.reason instanceof Error
            ? tRes.reason.message
            : 'Catalogue des démarches indisponible.'
        );
      }
      if (aRes.status === 'fulfilled') {
        setApplications(aRes.value.applications);
      } else {
        errs.push(
          aRes.reason instanceof Error
            ? aRes.reason.message
            : 'Historique des dossiers temporairement indisponible.'
        );
      }
      if (sRes.status === 'fulfilled') {
        setSignatories(sRes.value.signatories || []);
      }
      if (errs.length > 0) {
        setError(errs[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Allow handoff from ServicesView
  useEffect(() => {
    if (initialTypeId && types.length > 0) {
      const match = types.find(
        (t) => t.id === initialTypeId || t.procedureId === initialTypeId
      );
      if (match) {
        startNewApplication(match);
      }
      onConsumeInitialType?.();
    }
  }, [initialTypeId, types, onConsumeInitialType]);

  const startNewApplication = (appType: ApplicationType) => {
    setSelectedType(appType);
    setTab('nouvelle');
    setStep(1);
    setError(null);
    setNotice(null);
    setActiveApp(null);
    const initialCriteria: Record<string, string | boolean> = {};
    for (const f of appType.criteriaFields) {
      initialCriteria[f.key] = f.type === 'checkbox' ? false : '';
    }
    setCriteria(initialCriteria);
    const initialDocs: Record<
      string,
      { provided: boolean; referenceNumber: string; uploadedFile?: UploadedDocumentFile }
    > = {};
    for (const d of appType.requiredDocs) {
      initialDocs[d.id] = { provided: false, referenceNumber: '' };
    }
    setDocDecl(initialDocs);
    setUploadingDocs({});
    setHonorDeclarationAccepted(false);
    setDataConsentAccepted(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateStep1 = (): string | null => {
    if (
      !applicant.fullName.trim() ||
      !applicant.birthDate ||
      !applicant.birthPlace.trim() ||
      !applicant.phone.trim() ||
      !applicant.address.trim() ||
      !applicant.idNumber.trim()
    ) {
      return 'Veuillez compléter tous les champs obligatoires d’état civil et de contact.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(applicant.email.trim())) {
      return 'Veuillez saisir une adresse e-mail valide.';
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    if (!selectedType) return 'Aucune démarche sélectionnée.';
    for (const field of selectedType.criteriaFields) {
      const val = criteria[field.key];
      if (field.type === 'checkbox') {
        if (field.required && val !== true) {
          return `Veuillez confirmer le critère obligatoire : « ${field.label} ».`;
        }
      } else if (field.required && !String(val || '').trim()) {
        return `Veuillez renseigner : « ${field.label} ».`;
      }
    }
    return null;
  };

  const handleWizardFileUpload = async (docId: string, file: File) => {
    if (!selectedType) return;
    setError(null);
    setUploadingDocs((prev) => ({ ...prev, [docId]: true }));
    try {
      const base64Data = await readFileAsBase64(file);
      const res = await uploadAndAnalyzeDocument(ctx, {
        typeId: selectedType.id,
        docId,
        originalName: file.name,
        mimeType: file.type,
        base64Data,
        applicant: {
          fullName: applicant.fullName,
          birthDate: applicant.birthDate,
          birthPlace: applicant.birthPlace,
          idNumber: applicant.idNumber,
        },
      });
      setDocDecl((prev) => ({
        ...prev,
        [docId]: {
          provided: true,
          referenceNumber: prev[docId]?.referenceNumber || '',
          uploadedFile: res.file,
        },
      }));
      setNotice(
        res.file.analysis?.recommendedVerdict === 'conforme_a_valider'
          ? `Pièce « ${file.name} » analysée : pré-conforme (en attente de validation du service instructeur).`
          : `Pièce « ${file.name} » téléversée et pré-analysée. Vérifiez les observations ci-dessous.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingDocs((prev) => ({ ...prev, [docId]: false }));
    }
  };

  const handleDetailFileUpload = async (
    applicationId: string,
    docId: string,
    file: File
  ) => {
    setError(null);
    setUploadingDocs((prev) => ({ ...prev, [`${applicationId}:${docId}`]: true }));
    try {
      const base64Data = await readFileAsBase64(file);
      const res = await replaceApplicationDocument(ctx, applicationId, docId, {
        originalName: file.name,
        mimeType: file.type,
        base64Data,
        ownerEmail: detailApp?.applicant.email,
      });
      setDetailApp(res.application);
      setNotice('Pièce déposée et pré-analysée. Elle est prête pour l’instruction du service habilité.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du remplacement.');
    } finally {
      setUploadingDocs((prev) => ({ ...prev, [`${applicationId}:${docId}`]: false }));
    }
  };

  const handleDetailReanalyze = async (applicationId: string, docId: string) => {
    setError(null);
    setUploadingDocs((prev) => ({ ...prev, [`${applicationId}:${docId}`]: true }));
    try {
      const res = await reanalyzeApplicationDocument(
        ctx,
        applicationId,
        docId,
        detailApp?.applicant.email
      );
      setDetailApp(res.application);
      setNotice('Nouvelle pré-analyse automatique effectuée.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de relancer l’analyse.');
    } finally {
      setUploadingDocs((prev) => ({ ...prev, [`${applicationId}:${docId}`]: false }));
    }
  };

  const handleSubmitApplication = async (isDraft = false) => {
    if (!selectedType) return;
    setError(null);
    if (!isDraft) {
      for (const d of selectedType.requiredDocs) {
        const entry = docDecl[d.id];
        if (d.required && !entry?.uploadedFile) {
          setError(`Veuillez téléverser la pièce obligatoire : « ${d.label} ».`);
          return;
        }
      }
      if (selectedType.requiresHonorDeclaration !== false && !honorDeclarationAccepted) {
        setError('Veuillez cocher la déclaration sur l’honneur avant de soumettre le dossier.');
        return;
      }
      if (!dataConsentAccepted) {
        setError(
          'Veuillez accepter le consentement au traitement des données personnelles pour transmettre votre demande.'
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      const payload = {
        typeId: selectedType.id,
        isDraft,
        region,
        honorDeclarationAccepted,
        dataConsentAccepted,
        applicant: {
          ...applicant,
          fullName: applicant.fullName.trim(),
          email: applicant.email.trim().toLowerCase(),
        },
        criteriaAnswers: criteria,
        documentDeclarations: selectedType.requiredDocs.map((d) => ({
          docId: d.id,
          provided: Boolean(docDecl[d.id]?.uploadedFile),
          referenceNumber: (docDecl[d.id]?.referenceNumber || '').trim(),
          fileId: docDecl[d.id]?.uploadedFile?.id,
        })),
      };
      const res = await createApplication(ctx, payload);
      saveStoredRef(res.application.referenceCode);
      setActiveApp(res.application);
      setPayIdentifier('');
      setPayIdempotencyKey(makeIdempotencyKey());
      setStep(4);
      if (isDraft) {
        setNotice(
          `Brouillon enregistré sous la référence ${res.application.referenceCode}. Vous pouvez le compléter et le soumettre ultérieurement.`
        );
      } else if (res.application.feeAmountXof === 0 || res.application.status === 'soumise') {
        setNotice(
          `Demande transmise sous la référence ${res.application.referenceCode}. Aucune redevance en ligne n’est exigée à cette étape.`
        );
      } else {
        setNotice(
          `Dossier enregistré sous la référence ${res.application.referenceCode}. Procédez au règlement de la redevance.`
        );
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la soumission.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayDemo = async (targetApp: CitizenApplication) => {
    setError(null);
    setNotice(null);
    if (!payIdentifier.trim() || payIdentifier.trim().length < 4) {
      setError('Saisissez un identifiant de paiement valide (numéro de compte ou téléphone).');
      return;
    }
    setPaying(true);
    try {
      const res = await payApplicationDemo(ctx, targetApp.id, {
        method: payMethod,
        payerIdentifier: payIdentifier.trim(),
        idempotencyKey: payIdempotencyKey,
      });
      setActiveApp(res.application);
      setDetailApp(res.application);
      setNotice(
        res.duplicate
          ? `Transaction déjà confirmée — Reçu ${res.payment.receiptNumber}.`
          : `Règlement électronique confirmé — Quittance ${res.payment.receiptNumber}.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du traitement du règlement.');
    } finally {
      setPaying(false);
    }
  };

  const handleSendComplement = async (appId: string) => {
    if (!complementText.trim()) return;
    setComplementBusy(true);
    setError(null);
    try {
      const res = await submitApplicationComplement(
        ctx,
        appId,
        complementText.trim(),
        detailApp?.applicant.email
      );
      setDetailApp(res.application);
      setComplementText('');
      setNotice('Complément transmis au service instructeur.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur envoi du complément.');
    } finally {
      setComplementBusy(false);
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTrackingBusy(true);
    setError(null);
    setTrackResult(null);
    try {
      const res = await trackApplicationByCode(trackCode.trim(), trackEmail.trim() || undefined);
      setTrackResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Référence introuvable.');
    } finally {
      setTrackingBusy(false);
    }
  };

  const stats = useMemo(() => {
    return {
      total: applications.length,
      pendingPay: applications.filter((a) => a.status === 'paiement_en_attente').length,
      inProgress: applications.filter((a) =>
        [
          'brouillon',
          'soumise',
          'payee_demo',
          'en_instruction',
          'en_attente_verification',
          'en_attente_validation',
          'complement_requis',
        ].includes(a.status)
      ).length,
      ready: applications.filter(
        (a) =>
          a.status === 'prete_au_retrait' ||
          a.status === 'approuvee' ||
          a.status === 'cloturee'
      ).length,
    };
  }, [applications]);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-gov-in">
      {/* HEADER */}
      <div className="pb-7 border-b border-[#DCE2DE] flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="max-w-2xl space-y-2.5">
          <div className="gov-masthead-accent mb-3" aria-hidden="true" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
            Guichet citoyen numérique · République du Niger
          </p>
          <h1 className="font-serif-display text-3xl sm:text-[42px] font-semibold text-[#052014] leading-[1.08] tracking-[-0.015em]">
            Demandes administratives &amp; paiements
          </h1>
          <p className="text-sm text-[#3F5349] leading-relaxed">
            Déposez une demande de passeport, renouvellement, casier judiciaire, certificat de
            nationalité, acte de naissance ou création d&apos;entreprise, téléversez vos pièces
            justificatives et réglez la redevance en ligne avec quittance électronique.
          </p>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#DCE2DE] border border-[#DCE2DE] bg-white rounded-sm shrink-0 shadow-[var(--shadow-subtle)]">
          <div className="px-5 py-3.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#5B6F65]">Dossiers suivis</p>
            <p className="font-serif-display tabular-nums text-2xl font-semibold text-[#052014] leading-tight mt-0.5">
              {stats.total}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#5B6F65]">En cours</p>
            <p className="font-serif-display tabular-nums text-2xl font-semibold text-[#B84600] leading-tight mt-0.5">
              {stats.inProgress}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#5B6F65]">Approuvés</p>
            <p className="font-serif-display tabular-nums text-2xl font-semibold text-[#0E6F40] leading-tight mt-0.5">
              {stats.ready}
            </p>
          </div>
        </div>
      </div>

      {/* INSTITUTIONAL SECURITY & PROCESSING GUARANTEE */}
      <div className="bg-white border border-[#DCE2DE] rounded-sm px-5 py-3.5 text-xs text-[#24362D] flex items-start gap-3 no-print shadow-[var(--shadow-subtle)]">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#0E6F40]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="text-[#052014]">Guichet sécurisé &amp; traçabilité intégrale :</strong>{' '}
          chaque dossier reçoit une référence unique horodatée. Les pièces téléversées bénéficient
          d&apos;un contrôle préalable automatisé puis d&apos;une instruction et validation définitive
          par le service ministériel compétent.
        </p>
      </div>

      {/* TABS */}
      <div className="flex flex-wrap gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm w-fit no-print">
        {(
          [
            { id: 'nouvelle', label: 'Nouvelle demande', icon: FileText },
            { id: 'mes_demandes', label: `Mes demandes (${applications.length})`, icon: FileCheck2 },
            { id: 'suivi', label: 'Suivi & vérification', icon: Search },
            { id: 'services_citoyens', label: 'Coffre-fort, RDV & Réclamations', icon: FolderLock },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-sm cursor-pointer transition-all ${
                active
                  ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]'
                  : 'text-[#3F5349] hover:text-[#052014]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className="bg-[#E6F4EC] border border-[#0E8A4E]/25 text-[#0E8A4E] px-4 py-3 text-xs font-medium flex items-center gap-2 no-print"
          role="status"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          className="bg-[#FEE2E2] border border-[#DC2626]/25 text-[#991B1B] px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-3 no-print"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1 bg-white border border-[#991B1B]/30 text-[#991B1B] text-xs font-semibold rounded-sm hover:bg-[#FEF2F2] cursor-pointer whitespace-nowrap"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* TAB 1 : NOUVELLE DEMANDE */}
      {tab === 'nouvelle' && (
        <>
          {!selectedType ? (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE4DF] p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5 relative">
                    <Search className="w-4 h-4 text-[#5C6F65] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={typeSearch}
                      onChange={(e) => setTypeSearch(e.target.value)}
                      placeholder="Rechercher parmi les 49 démarches (passeport, NIF, bail, permis…)"
                      className="w-full border border-[#C5D1C9] pl-9 pr-3 py-2 text-xs rounded-sm bg-white"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <select
                      aria-label="Filtrer par domaine"
                      value={domainFilter}
                      onChange={(e) => setDomainFilter(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm bg-white"
                    >
                      <option value="all">Tous les domaines (A–H)</option>
                      {Object.entries(DOMAIN_SHORT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <select
                      aria-label="Filtrer par ministère"
                      value={ministryFilter}
                      onChange={(e) => setMinistryFilter(e.target.value)}
                      className="w-full border border-[#C5D1C9] px-3 py-2 text-xs rounded-sm bg-white"
                    >
                      <option value="all">Tous les ministères</option>
                      <option value="min-int">Intérieur · DST / MISP</option>
                      <option value="min-mae">Affaires Étrangères · MAEC/NE</option>
                      <option value="min-jus">Justice · MJDH</option>
                      <option value="min-com">Commerce · MCI</option>
                      <option value="min-fin">Finances · MEF / DGI</option>
                      <option value="min-edu">Éducation · MESRIT</option>
                      <option value="min-fp">Fonction publique · MFPT</option>
                      <option value="min-san">Santé · MSP</option>
                      <option value="min-urb">Urbanisme · MUH</option>
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-[#5C6F65]">
                  <strong className="font-mono text-[#0B3D26]">
                    {
                      types.filter((t) => {
                        if (
                          ministryFilter !== 'all' &&
                          t.ministryId !== ministryFilter &&
                          !t.coManagingMinistryIds?.includes(ministryFilter)
                        )
                          return false;
                        if (domainFilter !== 'all' && t.domainKey !== domainFilter) return false;
                        const q = typeSearch.trim().toLowerCase();
                        if (q) {
                          return `${t.code} ${t.title} ${t.shortTitle} ${t.ministryName} ${t.description}`
                            .toLowerCase()
                            .includes(q);
                        }
                        return true;
                      }).length
                    }
                  </strong>{' '}
                  démarche(s) affichée(s) · routage automatique vers le ministère compétent
                </p>
              </div>
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((k) => (
                    <div key={k} className="h-44 bg-white border border-[#DCE4DF] animate-pulse" />
                  ))}
                </div>
              ) : types.length === 0 ? (
                <div className="bg-white border border-[#DCE4DF] p-8 text-center space-y-3">
                  <p className="text-sm font-medium text-[#0B3D26]">
                    Le catalogue des démarches en ligne est en cours de reconnexion.
                  </p>
                  <p className="text-xs text-[#5C6F65]">
                    Cliquez ci-dessous pour relancer le chargement des démarches disponibles.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    className="px-5 py-2 bg-[#E05A00] text-white text-xs font-semibold rounded-sm hover:bg-[#C24A00] cursor-pointer"
                  >
                    Recharger les démarches
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {types
                    .filter((t) => {
                      if (
                        ministryFilter !== 'all' &&
                        t.ministryId !== ministryFilter &&
                        !t.coManagingMinistryIds?.includes(ministryFilter)
                      )
                        return false;
                      if (domainFilter !== 'all' && t.domainKey !== domainFilter) return false;
                      const q = typeSearch.trim().toLowerCase();
                      if (q) {
                        return `${t.code} ${t.title} ${t.shortTitle} ${t.ministryName} ${t.description}`
                          .toLowerCase()
                          .includes(q);
                      }
                      return true;
                    })
                    .map((t) => (
                    <article
                      key={t.id}
                      className="bg-white border border-[#DCE4DF] p-6 flex flex-col justify-between gap-4 hover:border-[#E05A00] transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6F65]">
                          <span className="font-mono text-[#C24A00]">{t.code}</span>
                          <span className="truncate font-medium text-[#0B3D26]">
                            {t.ministryName.replace("Ministère de l'", '').replace('Ministère du ', '').replace('Ministère de la ', '').replace('Ministère des ', '')}
                          </span>
                        </div>
                        <h2 className="font-serif-display text-2xl font-semibold text-[#0B3D26] leading-snug">
                          {t.shortTitle}
                        </h2>
                        {t.competentService && (
                          <p className="text-[11px] font-semibold text-[#0E8A4E] leading-snug">
                            Service : {t.competentService}
                          </p>
                        )}
                        {t.coManagingMinistryNames && t.coManagingMinistryNames.length > 0 && (
                          <p className="text-[10px] text-[#5C6F65] leading-snug">
                            Co-gestion : {t.coManagingMinistryNames.join(' · ')}
                          </p>
                        )}
                        <p className="text-xs text-[#41544A] leading-relaxed">{t.description}</p>
                      </div>

                      <div className="pt-4 border-t border-[#EEF3F0] space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[11px] text-[#5C6F65]">Tarif</span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#0B3D26] text-right">
                            {t.demoFeeAmountXof > 0
                              ? `${t.demoFeeAmountXof.toLocaleString('fr-FR')} FCFA`
                              : 'À confirmer au guichet'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => startNewApplication(t)}
                          className="w-full py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <span>Démarrer la demande</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-[#DCE4DF] p-6 sm:p-8 space-y-6">
              {/* Wizard header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-[#EEF3F0]">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedType(null);
                      setActiveApp(null);
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#41544A] hover:text-[#0B3D26] mb-2 cursor-pointer no-print"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Changer de démarche
                  </button>
                  <p className="font-mono text-[11px] text-[#C24A00]">
                    {selectedType.code} · {selectedType.ministryName}
                  </p>
                  <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#0B3D26] mt-0.5">
                    {selectedType.title}
                  </h2>
                  {selectedType.competentService && (
                    <p className="text-xs font-medium text-[#0E8A4E] mt-1">
                      Service instructeur : {selectedType.competentService}
                    </p>
                  )}
                  {selectedType.coManagingMinistryNames &&
                    selectedType.coManagingMinistryNames.length > 0 && (
                      <p className="text-[11px] text-[#5C6F65] mt-0.5">
                        Co-gestion interministérielle :{' '}
                        {selectedType.coManagingMinistryNames.join(' · ')}
                      </p>
                    )}
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] text-[#5C6F65]">Redevance administrative</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-[#0B3D26]">
                    {selectedType.demoFeeAmountXof.toLocaleString('fr-FR')} FCFA
                  </p>
                  <p className="text-[10px] text-[#5C6F65] max-w-[200px]">
                    Barème réglementaire de référence
                  </p>
                </div>
              </div>

              {/* Step progress */}
              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 no-print" aria-label="Étapes">
                {[
                  { n: 1, label: '1. Identité & contact' },
                  { n: 2, label: "2. Critères d'éligibilité" },
                  { n: 3, label: '3. Pièces & validation' },
                  { n: 4, label: '4. Paiement & reçu' },
                ].map((s) => (
                  <li
                    key={s.n}
                    className={`px-3 py-2 text-xs font-semibold border ${
                      step === s.n
                        ? 'bg-[#0B3D26] text-white border-[#0B3D26]'
                        : step > s.n
                        ? 'bg-[#E6F4EC] text-[#0E8A4E] border-[#0E8A4E]/25'
                        : 'bg-[#FFFFFF] text-[#5C6F65] border-[#DCE4DF]'
                    }`}
                  >
                    {s.label}
                  </li>
                ))}
              </ol>

              {/* STEP 1 : IDENTITÉ */}
              {step === 1 && (
                <div className="space-y-5">
                  <div className="bg-[#F7FAF8] p-4 border border-[#DCE4DF] text-xs text-[#41544A]">
                    <p className="font-semibold text-[#0B3D26] mb-1">
                      Rappel des conditions d&apos;éligibilité :
                    </p>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {selectedType.eligibilitySummary.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Nom et prénoms complets *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicant.fullName}
                        onChange={(e) => setApplicant({ ...applicant, fullName: e.target.value })}
                        placeholder="Conformément à l’acte de naissance"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Numéro CNI / Passeport / N° d’identité *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicant.idNumber}
                        onChange={(e) => setApplicant({ ...applicant, idNumber: e.target.value })}
                        placeholder="Ex. CNI-DEMO-12345"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Date de naissance *
                      </label>
                      <input
                        type="date"
                        required
                        value={applicant.birthDate}
                        onChange={(e) => setApplicant({ ...applicant, birthDate: e.target.value })}
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Lieu de naissance *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicant.birthPlace}
                        onChange={(e) => setApplicant({ ...applicant, birthPlace: e.target.value })}
                        placeholder="Ex. Niamey, Maradi, Zinder…"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Nationalité *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicant.nationality}
                        onChange={(e) => setApplicant({ ...applicant, nationality: e.target.value })}
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Téléphone *
                      </label>
                      <input
                        type="tel"
                        required
                        value={applicant.phone}
                        onChange={(e) => setApplicant({ ...applicant, phone: e.target.value })}
                        placeholder="+227 90 00 00 00"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Adresse e-mail (pour suivi sécurisé) *
                      </label>
                      <input
                        type="email"
                        required
                        value={applicant.email}
                        onChange={(e) => setApplicant({ ...applicant, email: e.target.value })}
                        placeholder="prenom.nom@example.com"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Adresse de résidence *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicant.address}
                        onChange={(e) => setApplicant({ ...applicant, address: e.target.value })}
                        placeholder="Quartier, commune, ville"
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                        Région / Représentation *
                      </label>
                      <select
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                      >
                        {NIGER_REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-[#EEF3F0]">
                    <button
                      type="button"
                      onClick={() => {
                        const err = validateStep1();
                        if (err) {
                          setError(err);
                          return;
                        }
                        setError(null);
                        setStep(2);
                      }}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235] cursor-pointer"
                    >
                      <span>Continuer vers les critères</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2 : CRITÈRES D'ÉLIGIBILITÉ */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedType.criteriaFields.map((field) => {
                      const val = criteria[field.key];
                      if (field.type === 'checkbox') {
                        return (
                          <label
                            key={field.key}
                            className="md:col-span-2 flex items-start gap-3 p-3.5 bg-[#F7FAF8] border border-[#DCE4DF] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={val === true}
                              onChange={(e) =>
                                setCriteria({ ...criteria, [field.key]: e.target.checked })
                              }
                              className="mt-0.5 accent-[#0B3D26]"
                            />
                            <span className="text-xs text-[#0B3D26] leading-relaxed">
                              {field.label} {field.required && <span className="text-[#991B1B]">*</span>}
                            </span>
                          </label>
                        );
                      }
                      return (
                        <div
                          key={field.key}
                          className={field.type === 'textarea' ? 'md:col-span-2' : ''}
                        >
                          <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                            {field.label} {field.required && '*'}
                          </label>
                          {field.type === 'select' ? (
                            <select
                              value={String(val || '')}
                              onChange={(e) =>
                                setCriteria({ ...criteria, [field.key]: e.target.value })
                              }
                              className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-white"
                            >
                              <option value="">— Sélectionner —</option>
                              {field.options?.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : field.type === 'textarea' ? (
                            <textarea
                              rows={3}
                              value={String(val || '')}
                              placeholder={field.placeholder}
                              maxLength={field.maxLength || 250}
                              onChange={(e) =>
                                setCriteria({ ...criteria, [field.key]: e.target.value })
                              }
                              className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                            />
                          ) : (
                            <input
                              type={field.type}
                              value={String(val || '')}
                              placeholder={field.placeholder}
                              maxLength={field.maxLength || 150}
                              onChange={(e) =>
                                setCriteria({ ...criteria, [field.key]: e.target.value })
                              }
                              className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
                            />
                          )}
                          {field.helperText && (
                            <p className="text-[11px] text-[#5C6F65] mt-1">{field.helperText}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-[#EEF3F0]">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#41544A] hover:text-[#0B3D26] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Retour
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const err = validateStep2();
                        if (err) {
                          setError(err);
                          return;
                        }
                        setError(null);
                        setStep(3);
                      }}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235] cursor-pointer"
                    >
                      <span>Continuer vers les pièces</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3 : TÉLÉVERSEMENT & PRÉ-ANALYSE AUTOMATIQUE */}
              {step === 3 && (() => {
                const reqDocs = selectedType.requiredDocs.filter((d) => d.required);
                const uploadedReqCount = reqDocs.filter((d) => Boolean(docDecl[d.id]?.uploadedFile)).length;
                const analyzedCount = selectedType.requiredDocs.filter(
                  (d) => docDecl[d.id]?.uploadedFile?.analysisStatus === 'analyse'
                ).length;
                const alertsCount = selectedType.requiredDocs.filter(
                  (d) =>
                    docDecl[d.id]?.uploadedFile?.analysis?.recommendedVerdict === 'rejet_suggere'
                ).length;
                const pct =
                  reqDocs.length > 0 ? Math.round((uploadedReqCount / reqDocs.length) * 100) : 100;

                return (
                <div className="space-y-5">
                  {/* Completeness & Double-Control Bar */}
                  <div className="bg-[#0B3D26] text-white p-5 border border-[#115235] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#FFD9BA]">
                          Contrôle documentaire intelligent · Validation par service habilité
                        </p>
                        <p className="text-[11px] text-[#C5D1C9] mt-0.5">
                          Chaque pièce déposée est vérifiée automatiquement (type, lisibilité,
                          cohérence d&apos;identité), puis instruite et approuvée par l&apos;autorité
                          compétente.
                        </p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <p className="font-mono tabular-nums text-lg font-semibold text-white">
                          {uploadedReqCount}/{reqDocs.length}
                        </p>
                        <p className="text-[10px] text-[#C5D1C9]">
                          pièces obligatoires déposées
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 bg-[#115235] overflow-hidden rounded-full">
                      <div
                        className="h-full bg-[#E05A00] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#C5D1C9]">
                      <span>{analyzedCount} analysée(s) automatiquement</span>
                      {alertsCount > 0 && (
                        <span className="text-[#FCA5A5] font-semibold">
                          {alertsCount} alerte(s) critique(s) à corriger ou vérifier
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {selectedType.requiredDocs.map((d) => {
                      const entry = docDecl[d.id] || { provided: false, referenceNumber: '' };
                      return (
                        <DocumentUploadCard
                          key={d.id}
                          ctx={ctx}
                          docId={d.id}
                          label={d.label}
                          required={d.required}
                          notes={d.notes}
                          referenceNumber={entry.referenceNumber}
                          onReferenceChange={(val) =>
                            setDocDecl((prev) => ({
                              ...prev,
                              [d.id]: { ...entry, referenceNumber: val },
                            }))
                          }
                          uploadedFile={entry.uploadedFile}
                          uploading={Boolean(uploadingDocs[d.id])}
                          onFileSelected={(file) => void handleWizardFileUpload(d.id, file)}
                          onRemove={() =>
                            setDocDecl((prev) => ({
                              ...prev,
                              [d.id]: {
                                provided: false,
                                referenceNumber: entry.referenceNumber,
                                uploadedFile: undefined,
                              },
                            }))
                          }
                        />
                      );
                    })}
                  </div>

                  {/* Summary */}
                  <div className="bg-[#F7FAF8] border border-[#DCE4DF] p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="text-[#5C6F65]">Demandeur</p>
                      <p className="font-semibold text-[#0B3D26] mt-0.5">{applicant.fullName}</p>
                      <p className="text-[#41544A]">
                        {applicant.email} · {region}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#5C6F65]">Administration</p>
                      <p className="font-semibold text-[#0B3D26] mt-0.5">
                        {selectedType.ministryName}
                      </p>
                      <p className="text-[#41544A]">{selectedType.pickupLocation}</p>
                    </div>
                    <div>
                      <p className="text-[#5C6F65]">Tarif / Redevance</p>
                      <p className="font-mono tabular-nums text-base font-semibold text-[#0B3D26] mt-0.5">
                        {selectedType.demoFeeAmountXof > 0
                          ? `${selectedType.demoFeeAmountXof.toLocaleString('fr-FR')} FCFA`
                          : 'À confirmer'}
                      </p>
                      <p className="text-[11px] text-[#5C6F65]">
                        {selectedType.demoFeeAmountXof > 0
                          ? 'Calculé selon le barème du service.'
                          : 'Information à confirmer auprès de l’administration compétente.'}
                      </p>
                    </div>
                  </div>

                  {/* Déclaration sur l'honneur & consentement données personnelles */}
                  <div className="bg-white border border-[#DCE4DF] p-4 space-y-3 text-xs">
                    {selectedType.requiresHonorDeclaration !== false && (
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={honorDeclarationAccepted}
                          onChange={(e) => setHonorDeclarationAccepted(e.target.checked)}
                          className="mt-0.5 accent-[#0B3D26]"
                        />
                        <span className="text-[#0B3D26] leading-relaxed">
                          <strong>Déclaration sur l&apos;honneur * :</strong> je certifie exactes et
                          sincères les informations renseignées ainsi que l&apos;authenticité des
                          pièces transmises.
                        </span>
                      </label>
                    )}
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dataConsentAccepted}
                        onChange={(e) => setDataConsentAccepted(e.target.checked)}
                        className="mt-0.5 accent-[#0B3D26]"
                      />
                      <span className="text-[#3F5349] leading-relaxed">
                        <strong>Consentement au traitement des données personnelles * :</strong>{' '}
                        j&apos;autorise l&apos;administration compétente à traiter ce dossier aux
                        seules fins d&apos;instruction et de délivrance de la démarche demandée.
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#EEF3F0]">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#41544A] hover:text-[#0B3D26] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Retour
                    </button>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitApplication(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#0B3D26] text-[#0B3D26] bg-white text-xs font-semibold rounded-sm hover:bg-[#F7FAF8] disabled:opacity-60 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Enregistrer en brouillon</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitApplication(false)}
                        className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm hover:bg-[#0A6F3E] disabled:opacity-60 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submitting
                            ? 'Enregistrement…'
                            : selectedType.demoFeeAmountXof > 0
                            ? 'Enregistrer le dossier et procéder au règlement'
                            : 'Soumettre la pré-demande au service compétent'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
                );
              })()}

              {/* STEP 4 : CONFIRMATION / PAIEMENT & REÇU */}
              {step === 4 && activeApp && (
                <div className="space-y-6">
                  {activeApp.status === 'brouillon' || activeApp.status === 'soumise' ? (
                    <div className="border border-[#0E8A4E]/30 bg-white overflow-hidden">
                      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
                      <div className="p-6 space-y-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#0E8A4E] flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            {activeApp.status === 'brouillon'
                              ? 'Brouillon sauvegardé (non encore transmis)'
                              : 'Pré-demande enregistrée et routée vers le service compétent'}
                          </p>
                          <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                            Référence : {activeApp.referenceCode}
                          </h3>
                          <p className="text-xs text-[#41544A]">
                            {activeApp.ministryName} · Région : {activeApp.region || region}
                          </p>
                          <p className="text-[11px] text-[#5C6F65] bg-[#F7FAF8] border border-[#DCE4DF] px-3 py-2 mt-2">
                            {activeApp.status === 'brouillon'
                              ? 'Votre brouillon n’a pas encore été transmis à l’administration. Retrouvez-le dans « Mes demandes ».'
                              : 'Aucun paiement en ligne n’est exigé sur cette pré-demande. Les éventuels frais officiels et délais réglementaires sont à confirmer auprès de l’administration compétente.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 pt-2 no-print">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedType(null);
                              setTab('mes_demandes');
                            }}
                            className="px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
                          >
                            Voir dans « Mes demandes »
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedType(null);
                              setActiveApp(null);
                              setStep(1);
                            }}
                            className="px-4 py-2 border border-[#C5D1C9] text-xs font-semibold text-[#0B3D26] rounded-sm cursor-pointer"
                          >
                            Nouvelle démarche
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : activeApp.status === 'paiement_en_attente' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-7 space-y-4">
                        <p className="text-xs font-semibold text-[#0B3D26] flex items-center gap-2">
                          <Wallet className="w-4 h-4 text-[#E05A00]" />
                          Sélectionner votre mode de règlement électronique
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(Object.keys(PAYMENT_METHOD_META) as PaymentMethod[]).map((method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPayMethod(method)}
                              className={`p-3 text-left border text-xs rounded-sm transition-colors cursor-pointer ${
                                payMethod === method
                                  ? 'bg-[#0B3D26] text-white border-[#0B3D26]'
                                  : 'bg-[#FFFFFF] text-[#0B3D26] border-[#DCE4DF] hover:border-[#E05A00]'
                              }`}
                            >
                              <CreditCard className="w-3.5 h-3.5 mb-1 opacity-80" />
                              <span className="font-semibold block">
                                {PAYMENT_METHOD_META[method].label}
                              </span>
                            </button>
                          ))}
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                            {PAYMENT_METHOD_META[payMethod].inputLabel}
                          </label>
                          <input
                            type="text"
                            value={payIdentifier}
                            onChange={(e) => setPayIdentifier(e.target.value)}
                            placeholder={PAYMENT_METHOD_META[payMethod].placeholder}
                            className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm font-mono bg-[#FFFFFF]"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={paying}
                          onClick={() => void handlePayDemo(activeApp)}
                          className="w-full sm:w-auto px-6 py-3 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm hover:bg-[#0A6F3E] disabled:opacity-60 cursor-pointer"
                        >
                          {paying
                            ? 'Validation du règlement…'
                            : `Régler ${activeApp.feeAmountXof.toLocaleString('fr-FR')} FCFA`}
                        </button>
                      </div>

                      <div className="lg:col-span-5 bg-[#F7FAF8] border border-[#DCE4DF] p-5 space-y-3 text-xs">
                        <p className="font-semibold text-[#0B3D26]">Récapitulatif de la commande</p>
                        <div className="flex justify-between">
                          <span className="text-[#5C6F65]">Référence dossier</span>
                          <span className="font-mono font-semibold text-[#0B3D26]">
                            {activeApp.referenceCode}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#5C6F65]">Bénéficiaire</span>
                          <span className="text-[#0B3D26]">{activeApp.applicant.fullName}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[#DCE4DF]">
                          <span className="font-semibold text-[#0B3D26]">Total à régler</span>
                          <span className="font-mono tabular-nums text-base font-semibold text-[#0B3D26]">
                            {activeApp.feeAmountXof.toLocaleString('fr-FR')} FCFA
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5C6F65] pt-1">
                          Transaction sécurisée et idempotente. Montant déterminé exclusivement
                          par le serveur.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-[#0E8A4E]/30 bg-white overflow-hidden">
                      <div className="h-[3px] w-full niger-tricolor-rule" aria-hidden="true" />
                      <div className="p-6 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <span className="hidden sm:inline-flex items-center justify-center w-16 h-12 p-1 bg-white border border-[#DCE4DF] rounded-sm shrink-0">
                            <img
                              src="/assets/aistudio/image_6f3b22af.png"
                              alt="Armoiries de la République du Niger"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          </span>
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[#0E8A4E] flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              Règlement enregistré — Quittance délivrée
                            </p>
                            <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                              Référence : {activeApp.referenceCode}
                            </h3>
                            {activeApp.payment && (
                              <div className="space-y-1">
                                <p className="font-mono text-xs text-[#41544A]">
                                  Quittance : {activeApp.payment.receiptNumber} ·{' '}
                                  {activeApp.payment.amountXof.toLocaleString('fr-FR')} FCFA ·{' '}
                                  {PAYMENT_METHOD_META[activeApp.payment.method].label}
                                </p>
                                {activeApp.payment.verificationCode && (
                                  <p className="font-mono text-[11px] font-semibold text-[#C24A00]">
                                    Code de contrôle d&apos;authenticité :{' '}
                                    {activeApp.payment.verificationCode}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="no-print inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Imprimer le reçu
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-3 pt-2 no-print">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedType(null);
                            setTab('mes_demandes');
                          }}
                          className="px-4 py-2 border border-[#C5D1C9] bg-white text-xs font-semibold text-[#0B3D26] rounded-sm cursor-pointer"
                        >
                          Voir dans « Mes demandes »
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedType(null);
                            setActiveApp(null);
                            setStep(1);
                          }}
                          className="px-4 py-2 text-xs font-semibold text-[#41544A] hover:text-[#0B3D26] cursor-pointer"
                        >
                          Déposer une autre demande
                        </button>
                      </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 2 : MES DEMANDES */}
      {tab === 'mes_demandes' && (
        <div className="bg-white border border-[#DCE4DF] overflow-x-auto">
          {applications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#41544A]">
              Aucune demande enregistrée pour le moment.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[840px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE4DF] bg-[#FFFFFF] text-[11px] font-semibold text-[#5C6F65]">
                  <th className="py-3 px-4">Référence</th>
                  <th className="py-3 px-4">Démarche</th>
                  <th className="py-3 px-4">Demandeur</th>
                  <th className="py-3 px-4">Pièces &amp; contrôle</th>
                  <th className="py-3 px-4">Règlement</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0]">
                {applications.map((app) => {
                  const st = APPLICATION_STATUS_META[app.status];
                  const uploadedCount = app.documentDeclarations.filter((d) => d.uploadedFile).length;
                  const validatedCount = app.humanDocsValidatedCount || 0;
                  return (
                    <tr key={app.id} className="hover:bg-[#FFFFFF]">
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0B3D26]">
                        {app.referenceCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0B3D26]">{app.typeTitle}</p>
                        <p className="text-[11px] text-[#5C6F65]">{app.ministryName}</p>
                      </td>
                      <td className="py-3 px-4 text-[#24362D]">{app.applicant.fullName}</td>
                      <td className="py-3 px-4">
                        {uploadedCount === 0 ? (
                          <span className="text-[11px] text-[#7D8F85]">Dossier enregistré</span>
                        ) : (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded-sm ${
                                app.aiGlobalStatus === 'pret_pour_revue'
                                  ? 'bg-[#E6F4EC] text-[#0E8A4E]'
                                  : app.aiGlobalStatus === 'alerte_detectee'
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : 'bg-[#EEF3F0] text-[#41544A]'
                              }`}
                            >
                              {app.aiGlobalStatus === 'pret_pour_revue'
                                ? 'Pré-conforme'
                                : app.aiGlobalStatus === 'alerte_detectee'
                                ? 'Alerte pièce'
                                : 'En revue'}
                              {typeof app.aiGlobalScore === 'number'
                                ? ` · ${app.aiGlobalScore}/100`
                                : ''}
                            </span>
                            <p className="font-mono tabular-nums text-[10px] text-[#5C6F65]">
                              {validatedCount}/{uploadedCount} validée(s) agent
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {app.payment ? (
                          <span className="text-[#0E8A4E]">
                            {app.payment.receiptNumber}
                          </span>
                        ) : (
                          <span className="text-[#92400E]">
                            {app.feeAmountXof.toLocaleString('fr-FR')} FCFA dû
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-sm ${st.surfaceClass} ${st.textClass}`}
                        >
                          {st.short}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailApp(app);
                            setComplementText('');
                            setPayIdempotencyKey(makeIdempotencyKey());
                          }}
                          className="text-[#0B3D26] font-semibold hover:text-[#C24A00] cursor-pointer"
                        >
                          Ouvrir →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 3 : SUIVI PAR RÉFÉRENCE */}
      {tab === 'suivi' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleTrackSubmit(e)}
            className="bg-white border border-[#DCE4DF] p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                Numéro de référence dossier *
              </label>
              <input
                type="text"
                required
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Ex. GOV360-2026-841029"
                className="w-full border border-[#C5D1C9] px-3 py-2 text-sm font-mono rounded-sm bg-[#FFFFFF]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                E-mail du demandeur (optionnel — détails complets)
              </label>
              <input
                type="email"
                value={trackEmail}
                onChange={(e) => setTrackEmail(e.target.value)}
                placeholder="Pour vérifier l’identité"
                className="w-full border border-[#C5D1C9] px-3 py-2 text-sm rounded-sm bg-[#FFFFFF]"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={trackingBusy}
                className="w-full py-2.5 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235] cursor-pointer"
              >
                {trackingBusy ? 'Recherche…' : 'Consulter le statut'}
              </button>
            </div>
          </form>

          {trackResult && (
            <div className="bg-white border border-[#DCE4DF] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEF3F0]">
                <div>
                  <p className="font-mono text-xs text-[#C24A00]">
                    {trackResult.application.referenceCode}
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26]">
                    {trackResult.application.typeTitle}
                  </h3>
                  <p className="text-xs text-[#5C6F65] flex items-center gap-1.5 mt-0.5">
                    <Building2 className="w-3.5 h-3.5" />
                    {trackResult.application.ministryName}
                  </p>
                  {trackResult.application.competentService && (
                    <p className="text-[11px] text-[#0E8A4E] font-medium mt-0.5">
                      Service compétent : {trackResult.application.competentService}
                    </p>
                  )}
                  {trackResult.application.coManagingMinistryNames &&
                    trackResult.application.coManagingMinistryNames.length > 0 && (
                      <p className="text-[11px] text-[#5C6F65] mt-0.5">
                        Co-gestion : {trackResult.application.coManagingMinistryNames.join(' · ')}
                      </p>
                    )}
                </div>
                <span
                  className={`px-3 py-1.5 text-xs font-semibold rounded-sm w-fit ${
                    APPLICATION_STATUS_META[trackResult.application.status].surfaceClass
                  } ${APPLICATION_STATUS_META[trackResult.application.status].textClass}`}
                >
                  {APPLICATION_STATUS_META[trackResult.application.status].label}
                </span>
              </div>

              {!trackResult.verifiedOwner && (
                <p className="text-[11px] text-[#5C6F65] bg-[#F7FAF8] px-3 py-2 border border-[#DCE4DF]">
                  Protection des données personnelles : seules les informations de statut sont
                  affichées. Saisissez l&apos;e-mail utilisé lors du dépôt pour afficher les détails
                  complets.
                </p>
              )}

              {trackResult.application.issuedDocument && (
                <div className="bg-[#E6F4EC]/70 border border-[#0E8A4E]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0B3D26] flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-[#0E8A4E]" />
                      {trackResult.application.issuedDocument.title}
                    </p>
                    <p className="font-mono text-[11px] text-[#41544A]">
                      N° {trackResult.application.issuedDocument.documentNumber} · Code{' '}
                      <strong className="text-[#C24A00]">
                        {trackResult.application.issuedDocument.verificationCode}
                      </strong>{' '}
                      · Émis le {trackResult.application.issuedDocument.issuedAt}
                    </p>
                    {trackResult.application.issuedDocument.ministerName && (
                      <p className="text-[11px] text-[#052014]">
                        <span className="text-[#5C6F65]">Ministre signataire :</span>{' '}
                        <strong>{trackResult.application.issuedDocument.ministerName}</strong>
                        {trackResult.application.issuedDocument.ministerTitle
                          ? ` — ${trackResult.application.issuedDocument.ministerTitle}`
                          : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {trackResult.verifiedOwner &&
                      trackResult.application.typeId === 'app-attestation-bac' && (
                        <button
                          type="button"
                          onClick={() => setBacPreviewApp(trackResult.application)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#8B7132]/50 bg-[#FEFCF5] text-[#5B491F] text-xs font-semibold rounded-sm hover:bg-[#F7F1DF] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Aperçu du Diplôme
                        </button>
                      )}
                    {trackResult.verifiedOwner && trackResult.application.id && (
                      <a
                        href={buildIssuedDocumentUrl(trackResult.application.id, {
                          email: trackEmail.trim(),
                          download: true,
                        })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Télécharger le PDF
                      </a>
                    )}
                  </div>
                </div>
              )}

              {trackResult.application.workflowSteps &&
                trackResult.application.workflowSteps.length > 0 && (
                  <IssuanceWorkflowStepper
                    steps={trackResult.application.workflowSteps}
                    ministerSignature={
                      trackResult.verifiedOwner
                        ? trackResult.application.ministerSignature
                        : undefined
                    }
                  />
                )}

              <ol className="space-y-2.5">
                {trackResult.application.timeline.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 text-xs border-b border-[#EEF3F0] pb-2.5">
                    <span className="font-mono tabular-nums text-[11px] text-[#5C6F65] shrink-0">
                      {ev.timestamp}
                    </span>
                    <div>
                      <p className="font-semibold text-[#0B3D26]">
                        {APPLICATION_STATUS_META[ev.status]?.short || ev.status} · {ev.actorName}
                      </p>
                      <p className="text-[#41544A] mt-0.5">{ev.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* PUBLIC RECEIPT VERIFICATION */}
          <div className="bg-white border border-[#DCE4DF] p-6 space-y-4">
            <div className="border-b border-[#EEF3F0] pb-3">
              <p className="text-xs font-medium text-[#C24A00] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Contrôle cryptographique public
              </p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26] mt-0.5">
                Vérifier l&apos;authenticité d&apos;une quittance
              </h3>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!receiptNum.trim()) return;
                setReceiptCheckBusy(true);
                setReceiptCheckResult(null);
                try {
                  const res = await verifyReceiptOnline(receiptNum, receiptVerifCode);
                  setReceiptCheckResult(res);
                } catch (err) {
                  setReceiptCheckResult({
                    authentic: false,
                    receiptNumber: receiptNum.trim(),
                    message: err instanceof Error ? err.message : 'Vérification impossible.',
                  });
                } finally {
                  setReceiptCheckBusy(false);
                }
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Numéro de quittance *
                </label>
                <input
                  type="text"
                  required
                  value={receiptNum}
                  onChange={(e) => setReceiptNum(e.target.value)}
                  placeholder="Ex. QUITT-GOV-2026-..."
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm font-mono rounded-sm bg-[#FFFFFF]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Code de contrôle (recommandé)
                </label>
                <input
                  type="text"
                  value={receiptVerifCode}
                  onChange={(e) => setReceiptVerifCode(e.target.value)}
                  placeholder="Ex. VRF-XXXX-XXXX"
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm font-mono rounded-sm bg-[#FFFFFF]"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={receiptCheckBusy}
                  className="w-full py-2.5 bg-[#E05A00] hover:bg-[#C24A00] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {receiptCheckBusy ? 'Contrôle…' : 'Vérifier la quittance'}
                </button>
              </div>
            </form>

            {receiptCheckResult && (
              <div
                className={`p-4 border text-xs space-y-1 ${
                  receiptCheckResult.authentic
                    ? 'bg-[#E6F4EC]/70 border-[#0E8A4E]/30 text-[#0B3D26]'
                    : 'bg-[#FEE2E2]/70 border-[#DC2626]/30 text-[#991B1B]'
                }`}
              >
                <p className="font-semibold">{receiptCheckResult.message}</p>
                {receiptCheckResult.authentic && (
                  <p className="font-mono text-[11px] text-[#24362D]">
                    {receiptCheckResult.receiptNumber} ·{' '}
                    {receiptCheckResult.amountXof?.toLocaleString('fr-FR')} FCFA ·{' '}
                    {receiptCheckResult.ministryName} · {receiptCheckResult.paidAt}{' '}
                    {receiptCheckResult.reconciled ? '· Rapprochée Trésor' : ''}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* PUBLIC OFFICIAL DOCUMENT VERIFICATION */}
          <div className="bg-white border border-[#DCE4DF] p-6 space-y-4">
            <div className="border-b border-[#EEF3F0] pb-3">
              <p className="text-xs font-medium text-[#0E8A4E] flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5" />
                Authenticité des actes officiels PDF
              </p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26] mt-0.5">
                Vérifier un document délivré (Acte, Casier, Nationalité, Bac, Passeport, Entreprise)
              </h3>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!docVerifCode.trim()) return;
                setDocVerifBusy(true);
                setDocVerifResult(null);
                try {
                  const res = await verifyIssuedDocument(docVerifCode);
                  setDocVerifResult(res);
                } catch (err) {
                  setDocVerifResult({
                    authentic: false,
                    verificationCode: docVerifCode.trim().toUpperCase(),
                    message: err instanceof Error ? err.message : 'Vérification impossible.',
                  });
                } finally {
                  setDocVerifBusy(false);
                }
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-9">
                <label className="block text-xs font-medium text-[#0B3D26] mb-1">
                  Code de contrôle figurant sur le PDF *
                </label>
                <input
                  type="text"
                  required
                  value={docVerifCode}
                  onChange={(e) => setDocVerifCode(e.target.value)}
                  placeholder="Ex. DOC-XXXX-XXXX"
                  className="w-full border border-[#C5D1C9] px-3 py-2 text-sm font-mono rounded-sm bg-[#FFFFFF]"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={docVerifBusy}
                  className="w-full py-2.5 bg-[#0B3D26] hover:bg-[#115235] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {docVerifBusy ? 'Contrôle…' : 'Vérifier l’acte'}
                </button>
              </div>
            </form>
            {docVerifResult && (
              <div
                className={`p-4 border text-xs space-y-1 ${
                  docVerifResult.authentic
                    ? 'bg-[#E6F4EC]/70 border-[#0E8A4E]/30 text-[#0B3D26]'
                    : 'bg-[#FEE2E2]/70 border-[#DC2626]/30 text-[#991B1B]'
                }`}
              >
                <p className="font-semibold">{docVerifResult.message}</p>
                {docVerifResult.authentic && (
                  <p className="font-mono text-[11px] text-[#24362D]">
                    {docVerifResult.title} · N° {docVerifResult.documentNumber} · Titulaire :{' '}
                    {docVerifResult.holderInitials} · Émis le {docVerifResult.issuedAt} · SHA-256{' '}
                    {docVerifResult.sha256Prefix}…
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4 : COFFRE-FORT NUMÉRIQUE, QR, RDV, RÉCLAMATIONS & FILE D'ATTENTE */}
      {tab === 'services_citoyens' && (
        <CitizenServicesHub ctx={ctx} applications={applications} />
      )}

      {/* DETAIL / RECEIPT / COMPLEMENT MODAL */}
      {detailApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#062819]/60 backdrop-blur-[2px] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#DCE4DF] w-full max-w-2xl rounded-sm p-6 sm:p-8 shadow-xl max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EEF3F0]">
              <div>
                <p className="font-mono text-xs text-[#C24A00]">
                  {detailApp.referenceCode} · Dossier administratif enregistré
                </p>
                <h3 className="font-serif-display text-2xl font-semibold text-[#0B3D26] mt-0.5">
                  {detailApp.typeTitle}
                </h3>
                <p className="text-xs text-[#5C6F65] mt-0.5">{detailApp.ministryName}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailApp(null)}
                aria-label="Fermer"
                className="p-1.5 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer no-print"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`px-3 py-1 text-xs font-semibold rounded-sm ${
                  APPLICATION_STATUS_META[detailApp.status].surfaceClass
                } ${APPLICATION_STATUS_META[detailApp.status].textClass}`}
              >
                {APPLICATION_STATUS_META[detailApp.status].label}
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#C5D1C9] text-xs font-semibold text-[#0B3D26] rounded-sm cursor-pointer hover:bg-[#F7FAF8]"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimer reçu / récapitulatif
              </button>
            </div>

            {detailApp.issuedDocument && (
              <div className="bg-[#E6F4EC]/80 border border-[#0E8A4E]/35 p-4 text-xs space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0B3D26] flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-[#0E8A4E]" />
                      Document officiel PDF délivré : {detailApp.issuedDocument.title}
                    </p>
                    <p className="font-mono text-[11px] text-[#41544A]">
                      N° {detailApp.issuedDocument.documentNumber} · Code{' '}
                      <strong className="text-[#C24A00]">
                        {detailApp.issuedDocument.verificationCode}
                      </strong>{' '}
                      · Émis le {detailApp.issuedDocument.issuedAt}
                    </p>
                    {(detailApp.issuedDocument.template === 'casier_judiciaire' ||
                      detailApp.issuedDocument.ministerName ||
                      detailApp.ministerSignature?.ministerName) && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {detailApp.issuedDocument.template === 'casier_judiciaire' ? (
                          <div className="text-[11px] text-[#052014] space-y-0.5">
                            <p>
                              <span className="text-[#5C6F65]">Greffier en Chef :</span>{' '}
                              <strong>
                                {detailApp.issuedDocument.directorName ||
                                  detailApp.ministerSignature?.ministerName ||
                                  'Greffe en Chef — TGI'}
                              </strong>
                            </p>
                            <p>
                              <span className="text-[#5C6F65]">Visa au Parquet :</span>{' '}
                              <strong>
                                {detailApp.issuedDocument.prosecutorName ||
                                  detailApp.ministerSignature?.coSignatoryName ||
                                  'Le Procureur de la République'}
                              </strong>
                            </p>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#052014]">
                            <span className="text-[#5C6F65]">Ministre signataire :</span>{' '}
                            <strong>
                              {detailApp.issuedDocument.ministerName ||
                                detailApp.ministerSignature?.ministerName}
                            </strong>
                            {(detailApp.issuedDocument.ministerTitle ||
                              detailApp.ministerSignature?.ministerTitle) && (
                              <span className="text-[#5C6F65]">
                                {' '}
                                —{' '}
                                {detailApp.issuedDocument.ministerTitle ||
                                  detailApp.ministerSignature?.ministerTitle}
                              </span>
                            )}
                          </p>
                        )}
                        {detailApp.ministerSignature?.signatureDataUrl && (
                          <img
                            src={detailApp.ministerSignature.signatureDataUrl}
                            alt="Signature officielle"
                            className="h-7 max-w-[110px] object-contain border border-[#E5D7BC] bg-[#FEFCF5] px-1.5 py-0.5 rounded-sm"
                          />
                        )}
                      </div>
                    )}
                    <p className="text-[11px] text-[#5C6F65]">
                      Statut e-mail :{' '}
                      {detailApp.issuedDocument.emailStatus === 'envoye'
                        ? `Envoyé à ${detailApp.issuedDocument.emailSentTo}`
                        : detailApp.issuedDocument.emailStatus === 'en_attente_smtp'
                        ? 'En attente de configuration du serveur SMTP (PDF disponible en téléchargement direct).'
                        : detailApp.issuedDocument.emailError || 'Non transmis par e-mail'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0 no-print">
                    <QrCodeCard
                      value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?verify=${encodeURIComponent(detailApp.issuedDocument.verificationCode)}`}
                      label="QR officiel"
                      size={84}
                    />
                    <div className="flex flex-col gap-2">
                      {detailApp.typeId === 'app-attestation-bac' && (
                        <button
                          type="button"
                          onClick={() => setBacPreviewApp(detailApp)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#8B7132]/50 bg-[#FEFCF5] text-[#5B491F] text-xs font-semibold rounded-sm hover:bg-[#F7F1DF] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Aperçu du Diplôme officiel
                        </button>
                      )}
                      <a
                        href={buildIssuedDocumentUrl(detailApp.id, {
                          ctx,
                          email: detailApp.applicant.email,
                          download: true,
                        })}
                        download={detailApp.issuedDocument.fileName}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm hover:bg-[#115235]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Télécharger le PDF
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detailApp.workflowSteps && detailApp.workflowSteps.length > 0 && (
              <IssuanceWorkflowStepper
                steps={detailApp.workflowSteps}
                ministerSignature={detailApp.ministerSignature}
              />
            )}

            {!detailApp.issuedDocument && detailApp.typeId === 'app-attestation-bac' && (
              <div className="flex justify-end no-print">
                <button
                  type="button"
                  onClick={() => setBacPreviewApp(detailApp)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#8B7132]/50 bg-[#FEFCF5] text-[#5B491F] text-xs font-semibold rounded-sm hover:bg-[#F7F1DF] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Aperçu du Diplôme officiel
                </button>
              </div>
            )}

            {detailApp.payment && (
              <div className="bg-[#E6F4EC]/60 border border-[#0E8A4E]/25 p-4 text-xs space-y-1">
                <p className="font-semibold text-[#0E8A4E]">
                  Quittance électronique de règlement
                </p>
                <p className="font-mono text-[#0B3D26]">
                  N° {detailApp.payment.receiptNumber} ·{' '}
                  {detailApp.payment.amountXof.toLocaleString('fr-FR')} FCFA ·{' '}
                  {PAYMENT_METHOD_META[detailApp.payment.method].label} ·{' '}
                  {detailApp.payment.paidAt}
                </p>
              </div>
            )}

            {detailApp.status === 'paiement_en_attente' && (
              <div className="bg-[#FEF3C7]/60 border border-[#D97706]/30 p-4 space-y-3 no-print">
                <p className="text-xs font-semibold text-[#92400E]">
                  Régler la redevance administrative ({detailApp.feeAmountXof.toLocaleString('fr-FR')} FCFA)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="border border-[#C5D1C9] bg-white px-2.5 py-2 text-xs rounded-sm"
                  >
                    {(Object.keys(PAYMENT_METHOD_META) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_META[m].label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={payIdentifier}
                    onChange={(e) => setPayIdentifier(e.target.value)}
                    placeholder={PAYMENT_METHOD_META[payMethod].placeholder}
                    className="border border-[#C5D1C9] bg-white px-2.5 py-2 text-xs font-mono rounded-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => void handlePayDemo(detailApp)}
                  className="px-4 py-2 bg-[#0E8A4E] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {paying ? 'Traitement…' : 'Confirmer le règlement'}
                </button>
              </div>
            )}

            {detailApp.status === 'complement_requis' && (
              <div className="bg-[#FEF3C7]/60 border border-[#D97706]/30 p-4 space-y-2.5 no-print">
                <p className="text-xs font-semibold text-[#92400E]">
                  Complément demandé par le service instructeur :
                </p>
                <p className="text-xs text-[#0B3D26]">{detailApp.complementRequestNote}</p>
                <textarea
                  rows={2}
                  value={complementText}
                  onChange={(e) => setComplementText(e.target.value)}
                  placeholder="Indiquez la précision ou la référence demandée…"
                  className="w-full border border-[#C5D1C9] bg-white px-3 py-2 text-xs rounded-sm"
                />
                <button
                  type="button"
                  disabled={complementBusy || complementText.trim().length < 5}
                  onClick={() => void handleSendComplement(detailApp.id)}
                  className="px-4 py-2 bg-[#0B3D26] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {complementBusy ? 'Envoi…' : 'Transmettre le complément'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-[#EEF3F0] pt-4">
              <div>
                <p className="text-[#5C6F65]">Identité</p>
                <p className="font-semibold text-[#0B3D26]">{detailApp.applicant.fullName}</p>
                <p className="text-[#41544A]">
                  Né(e) le {detailApp.applicant.birthDate} à {detailApp.applicant.birthPlace}
                </p>
                <p className="text-[#41544A]">{detailApp.applicant.idNumber}</p>
              </div>
              <div>
                <p className="text-[#5C6F65]">Contact</p>
                <p className="text-[#0B3D26]">{detailApp.applicant.email}</p>
                <p className="text-[#41544A]">{detailApp.applicant.phone}</p>
                <p className="text-[#41544A]">{detailApp.applicant.address}</p>
              </div>
            </div>

            {/* Pièces justificatives & pré-analyse IA */}
            <div className="border-t border-[#EEF3F0] pt-4 space-y-3 no-print">
              <p className="text-xs font-semibold text-[#0B3D26]">
                Pièces justificatives & état de pré-analyse automatique
              </p>
              <div className="space-y-3">
                {detailApp.documentDeclarations.map((decl) => (
                  <DocumentUploadCard
                    key={decl.docId}
                    ctx={ctx}
                    compact
                    docId={decl.docId}
                    label={decl.label}
                    required={true}
                    referenceNumber={decl.referenceNumber}
                    ownerEmail={detailApp.applicant.email}
                    onReferenceChange={() => {}}
                    uploadedFile={decl.uploadedFile}
                    uploading={Boolean(uploadingDocs[`${detailApp.id}:${decl.docId}`])}
                    onFileSelected={(file) =>
                      void handleDetailFileUpload(detailApp.id, decl.docId, file)
                    }
                    onReanalyze={
                      decl.uploadedFile
                        ? () => void handleDetailReanalyze(detailApp.id, decl.docId)
                        : undefined
                    }
                  />
                ))}
              </div>
            </div>

            <div className="border-t border-[#EEF3F0] pt-4">
              <p className="text-xs font-semibold text-[#0B3D26] mb-2">Historique du dossier</p>
              <ol className="space-y-2">
                {detailApp.timeline.map((ev) => (
                  <li key={ev.id} className="text-xs flex items-start gap-3">
                    <span className="font-mono text-[11px] text-[#5C6F65] shrink-0">
                      {ev.timestamp}
                    </span>
                    <div>
                      <span className="font-semibold text-[#0B3D26]">
                        {APPLICATION_STATUS_META[ev.status]?.short || ev.status}
                      </span>
                      <span className="text-[#5C6F65]"> · {ev.actorName}</span>
                      <p className="text-[#41544A]">{ev.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Modal Aperçu officiel du Diplôme de Bachelier (A4 Paysage) */}
      {bacPreviewApp && (() => {
        const eduSig = signatories.find((s) => s.id === 'min-edu');
        const answers = bacPreviewApp.criteriaAnswers || {};
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#052014]/80 backdrop-blur-[2px] p-4 no-print"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBacPreviewApp(null);
            }}
          >
            <div className="bg-[#F4F6F4] border border-[#DCE2DE] w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-sm shadow-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B84600]">
                    République du Niger · MESRIT / OBEECS
                  </p>
                  <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                    Diplôme de Bachelier de l&apos;Enseignement du Second Degré
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBacPreviewApp(null)}
                  className="p-2 bg-white border border-[#C5D1C9] rounded-sm text-[#3F5349] hover:text-[#052014] cursor-pointer"
                  aria-label="Fermer l'aperçu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <BacDiplomaPreview
                numero={String(answers.attestationNumber || bacPreviewApp.referenceCode?.slice(-5) || '—')}
                serie={String(answers.serie || 'D')}
                deliberationDate={String(answers.sessionYear || 'SESSION EN COURS')}
                holderName={bacPreviewApp.applicant?.fullName?.toUpperCase() || 'TITULAIRE'}
                birthDate={bacPreviewApp.applicant?.birthDate || '—'}
                birthPlace={bacPreviewApp.applicant?.birthPlace || '—'}
                registrationNumber={
                  bacPreviewApp.issuedDocument?.documentNumber ||
                  bacPreviewApp.referenceCode ||
                  'EN ATTENTE'
                }
                issuedDate={bacPreviewApp.issuedDocument?.issuedAt || 'EN ATTENTE DE DÉLIVRANCE'}
                directorTitle={eduSig?.directorTitle || "Le Directeur Général de l'OBEECS"}
                directorName={eduSig?.directorName || 'Pr ALHOU Bassirou'}
                directorSignatureDataUrl={eduSig?.directorSignatureDataUrl}
                ministerTitle={
                  bacPreviewApp.ministerSignature?.ministerTitle ||
                  bacPreviewApp.issuedDocument?.ministerTitle ||
                  eduSig?.ministerTitle ||
                  "Le Ministre de l'ES/R/IT"
                }
                ministerName={
                  bacPreviewApp.ministerSignature?.ministerName ||
                  bacPreviewApp.issuedDocument?.ministerName ||
                  eduSig?.ministerName ||
                  'Pr MAMADOU Saïdou'
                }
                ministerSignatureDataUrl={
                  bacPreviewApp.ministerSignature?.signatureDataUrl ||
                  eduSig?.ministerSignatureDataUrl
                }
                verificationCode={bacPreviewApp.issuedDocument?.verificationCode || 'APERÇU-OFFICIEL'}
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
