import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCheck2,
  FolderLock,
  Receipt,
  Send,
  Ticket,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  CitizenApplication,
  CitizenAppointment,
  CitizenComplaint,
  Ministry,
  QueueTicket,
} from '../../types/domain';
import {
  buildIssuedDocumentUrl,
  createAppointment,
  createComplaint,
  createQueueTicket,
  fetchAppointments,
  fetchComplaints,
  fetchMeta,
  fetchQueueTickets,
} from '../../lib/api';
import { QrCodeCard } from '../ui/QrCodeCard';

interface CitizenServicesHubProps {
  ctx: ActiveSessionContext;
  applications: CitizenApplication[];
}

type HubSubTab = 'coffre' | 'rdv' | 'reclamations' | 'file';

const REGIONS = [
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

const RDV_SLOTS = ['08h30 - 09h30', '09h30 - 10h30', '10h30 - 11h30', '14h30 - 15h30', '15h30 - 16h30'];

const APPOINTMENT_STATUS_LABELS: Record<CitizenAppointment['status'], string> = {
  en_attente: 'En attente de confirmation',
  confirme: 'Confirmé',
  honore: 'Honoré',
  annule: 'Annulé',
};

const COMPLAINT_STATUS_LABELS: Record<CitizenComplaint['status'], string> = {
  nouvelle: 'Nouvelle',
  en_analyse: 'En cours d’analyse',
  repondue: 'Réponse apportée',
  cloturee: 'Clôturée',
};

const TICKET_STATUS_LABELS: Record<QueueTicket['status'], string> = {
  en_attente: 'En attente',
  appele: 'Appelé au guichet',
  servi: 'Servi',
  annule: 'Annulé',
};

export function CitizenServicesHub({ ctx, applications }: CitizenServicesHubProps) {
  const [subTab, setSubTab] = useState<HubSubTab>('coffre');
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [lookupEmail, setLookupEmail] = useState(ctx.userEmail || '');

  // Transversal data
  const [appointments, setAppointments] = useState<CitizenAppointment[]>([]);
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [tickets, setTickets] = useState<QueueTicket[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // RDV Form
  const [rdvMinistryId, setRdvMinistryId] = useState('min-int');
  const [rdvService, setRdvService] = useState('');
  const [rdvRegion, setRdvRegion] = useState('Niamey');
  const [rdvName, setRdvName] = useState(ctx.authenticated ? ctx.userName : '');
  const [rdvEmail, setRdvEmail] = useState(ctx.userEmail || '');
  const [rdvPhone, setRdvPhone] = useState('');
  const [rdvPurpose, setRdvPurpose] = useState('');
  const [rdvDate, setRdvDate] = useState('');
  const [rdvSlot, setRdvSlot] = useState(RDV_SLOTS[0]);

  // Complaint Form
  const [compMinistryId, setCompMinistryId] = useState('min-int');
  const [compAppRef, setCompAppRef] = useState('');
  const [compCategory, setCompCategory] = useState<CitizenComplaint['category']>('retard');
  const [compSubject, setCompSubject] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compName, setCompName] = useState(ctx.authenticated ? ctx.userName : '');
  const [compEmail, setCompEmail] = useState(ctx.userEmail || '');

  // Queue Ticket Form
  const [tktMinistryId, setTktMinistryId] = useState('min-int');
  const [tktService, setTktService] = useState('');
  const [tktRegion, setTktRegion] = useState('Niamey');
  const [tktName, setTktName] = useState(ctx.authenticated ? ctx.userName : '');
  const [tktEmail, setTktEmail] = useState(ctx.userEmail || '');

  useEffect(() => {
    fetchMeta()
      .then((m) => {
        setMinistries(m.ministries);
        if (m.ministries[0]) {
          setRdvMinistryId(m.ministries[0].id);
          setCompMinistryId(m.ministries[0].id);
          setTktMinistryId(m.ministries[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const loadTransversal = useCallback(
    async (email?: string) => {
      const targetEmail = (email ?? lookupEmail).trim().toLowerCase();
      if (!ctx.authenticated && !targetEmail) return;
      try {
        const [a, c, t] = await Promise.all([
          fetchAppointments(ctx, targetEmail ? { email: targetEmail } : undefined),
          fetchComplaints(ctx, targetEmail ? { email: targetEmail } : undefined),
          fetchQueueTickets(ctx, targetEmail || undefined),
        ]);
        setAppointments(a.appointments || []);
        setComplaints(c.complaints || []);
        setTickets(t.tickets || []);
      } catch {
        // quiet refresh
      }
    },
    [ctx, lookupEmail]
  );

  useEffect(() => {
    void loadTransversal();
  }, [loadTransversal]);

  const issuedDocs = useMemo(
    () => applications.filter((a) => Boolean(a.issuedDocument)),
    [applications]
  );

  const receipts = useMemo(
    () => applications.filter((a) => Boolean(a.payment)),
    [applications]
  );

  const handleBookRdv = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await createAppointment({
        ministryId: rdvMinistryId,
        serviceName: rdvService.trim(),
        region: rdvRegion,
        citizenName: rdvName.trim(),
        citizenEmail: rdvEmail.trim(),
        citizenPhone: rdvPhone.trim(),
        purpose: rdvPurpose.trim(),
        date: rdvDate,
        slot: rdvSlot,
      });
      setLookupEmail(rdvEmail.trim());
      setNotice(`Rendez-vous enregistré sous la référence ${res.appointment.referenceCode}.`);
      setRdvService('');
      setRdvPurpose('');
      await loadTransversal(rdvEmail.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de réservation.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateComplaint = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await createComplaint({
        ministryId: compMinistryId,
        applicationRef: compAppRef.trim() || undefined,
        category: compCategory,
        subject: compSubject.trim(),
        description: compDesc.trim(),
        citizenName: compName.trim(),
        citizenEmail: compEmail.trim(),
      });
      setLookupEmail(compEmail.trim());
      setNotice(`Réclamation transmise sous la référence ${res.complaint.referenceCode}.`);
      setCompSubject('');
      setCompDesc('');
      setCompAppRef('');
      await loadTransversal(compEmail.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’envoi de la réclamation.');
    } finally {
      setBusy(false);
    }
  };

  const handleTakeTicket = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await createQueueTicket({
        ministryId: tktMinistryId,
        serviceName: tktService.trim(),
        region: tktRegion,
        citizenName: tktName.trim(),
        citizenEmail: tktEmail.trim(),
      });
      setLookupEmail(tktEmail.trim());
      setNotice(
        `Ticket électronique ${res.ticket.ticketCode} généré — position n°${res.ticket.position} (~${res.ticket.estimatedWaitMin} min).`
      );
      setTktService('');
      await loadTransversal(tktEmail.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du ticket.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: HubSubTab; label: string; icon: typeof FolderLock }[] = [
    { id: 'coffre', label: `Coffre-fort & QR (${issuedDocs.length})`, icon: FolderLock },
    { id: 'rdv', label: 'Rendez-vous', icon: CalendarClock },
    { id: 'reclamations', label: 'Réclamations', icon: AlertTriangle },
    { id: 'file', label: 'Tickets file d’attente', icon: Ticket },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 bg-[#ECF0ED] border border-[#DCE2DE] p-1 rounded-sm">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                setError(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-[#052014] shadow-sm'
                  : 'text-[#4F6359] hover:text-[#052014]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex items-center gap-2 bg-[#E6F4EC] border border-[#0E6F40]/30 px-4 py-3 text-xs text-[#0B3D26] rounded-sm">
          <CheckCircle2 className="w-4 h-4 text-[#0E6F40] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#FEE2E2]/80 border border-[#991B1B]/30 px-4 py-3 text-xs text-[#991B1B] rounded-sm">
          {error}
        </div>
      )}

      {/* A. COFFRE-FORT NUMÉRIQUE CITOYEN & QR CODE */}
      {subTab === 'coffre' && (
        <div className="space-y-6">
          <section className="bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <div className="border-b border-[#ECF0ED] pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B84600]">
                Espace personnel sécurisé
              </p>
              <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
                Coffre-fort numérique des actes officiels
              </h3>
              <p className="text-xs text-[#5B6F65] mt-0.5">
                Retrouvez vos documents délivrés accompagnés de leur QR code officiel de vérification et vos quittances électroniques.
              </p>
            </div>

            {issuedDocs.length === 0 ? (
              <p className="text-xs text-[#5B6F65] py-6">
                Aucun document officiel délivré dans votre coffre-fort pour le moment. Dès qu’un dossier est approuvé et signé, son PDF certifié et son code QR apparaissent ici.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {issuedDocs.map((app) => {
                  const doc = app.issuedDocument!;
                  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(doc.verificationCode)}`;
                  return (
                    <article
                      key={app.id}
                      className="border border-[#DCE2DE] bg-[#FAFBFA] p-4 rounded-sm flex flex-col sm:flex-row gap-4 justify-between"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E6F40]">
                          <FileCheck2 className="w-4 h-4" />
                          {doc.title}
                        </p>
                        <p className="text-xs text-[#052014] font-medium">{app.applicant.fullName}</p>
                        <p className="text-[11px] font-mono text-[#4F6359]">
                          N° {doc.documentNumber} · Émis le {doc.issuedAt}
                        </p>
                        <p className="text-[11px] font-mono text-[#B84600]">
                          Code : {doc.verificationCode}
                        </p>
                        {doc.template === 'casier_judiciaire' ? (
                          <p className="text-[11px] text-[#3F5349]">
                            Signé par :{' '}
                            <strong>{doc.directorName || 'Le Greffier en Chef'}</strong> &amp;{' '}
                            <strong>{doc.prosecutorTitle || 'Le Procureur de la République'}</strong>
                          </p>
                        ) : (
                          doc.ministerName && (
                            <p className="text-[11px] text-[#3F5349]">
                              Signé par : <strong>{doc.ministerName}</strong>
                            </p>
                          )
                        )}
                        <div className="pt-2">
                          <a
                            href={buildIssuedDocumentUrl(app.id, {
                              ctx,
                              email: app.applicant.email,
                              download: true,
                            })}
                            download={doc.fileName}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#052014] text-white text-[11px] font-semibold rounded-sm hover:bg-[#0E6F40]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Télécharger PDF
                          </a>
                        </div>
                      </div>
                      <QrCodeCard value={verifyUrl} label={doc.verificationCode} size={96} />
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#B84600]" />
              Quittances électroniques enregistrées ({receipts.length})
            </h4>
            {receipts.length === 0 ? (
              <p className="text-xs text-[#5B6F65]">Aucune quittance enregistrée pour vos dossiers.</p>
            ) : (
              <div className="divide-y divide-[#ECF0ED] border border-[#DCE2DE] rounded-sm">
                {receipts.map((app) => (
                  <div key={app.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#052014]">{app.typeTitle}</p>
                      <p className="font-mono text-[11px] text-[#5B6F65]">
                        Quittance {app.payment!.receiptNumber} · Dossier {app.referenceCode} · {app.payment!.paidAt}
                      </p>
                    </div>
                    <p className="font-mono font-semibold text-[#0E6F40]">
                      {app.payment!.amountXof.toLocaleString('fr-FR')} FCFA
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Email lookup bar for anonymous citizens on RDV / Réclamations / File */}
      {subTab !== 'coffre' && !ctx.authenticated && (
        <div className="bg-[#F8FAF9] border border-[#DCE2DE] p-4 rounded-sm flex flex-wrap items-center gap-3">
          <p className="text-xs text-[#3F5349] flex-1 min-w-[220px]">
            Saisissez votre adresse e-mail pour retrouver vos rendez-vous, réclamations ou tickets :
          </p>
          <input
            type="email"
            value={lookupEmail}
            onChange={(e) => setLookupEmail(e.target.value)}
            placeholder="votre.email@exemple.ne"
            className="border border-[#C2CCC5] bg-white px-3 py-1.5 text-xs rounded-sm w-60"
          />
          <button
            type="button"
            onClick={() => void loadTransversal(lookupEmail)}
            className="px-3.5 py-1.5 bg-[#052014] text-white text-xs font-semibold rounded-sm cursor-pointer"
          >
            Actualiser
          </button>
        </div>
      )}

      {/* B. RENDEZ-VOUS ADMINISTRATIFS */}
      {subTab === 'rdv' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleBookRdv} className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
              Réserver un rendez-vous administratif
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Ministère *</label>
                <select value={rdvMinistryId} onChange={(e) => setRdvMinistryId(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {ministries.map((m) => (
                    <option key={m.id} value={m.id}>{m.acronym} — {m.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Service / guichet *</label>
                <input required value={rdvService} onChange={(e) => setRdvService(e.target.value)} placeholder="Ex. Guichet passeports" className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Région</label>
                <select value={rdvRegion} onChange={(e) => setRdvRegion(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Date souhaitée *</label>
                <input required type="date" value={rdvDate} onChange={(e) => setRdvDate(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Créneau *</label>
                <select value={rdvSlot} onChange={(e) => setRdvSlot(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {RDV_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Nom complet *</label>
                <input required value={rdvName} onChange={(e) => setRdvName(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Téléphone</label>
                <input value={rdvPhone} onChange={(e) => setRdvPhone(e.target.value)} placeholder="+227 ..." className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Adresse e-mail *</label>
                <input required type="email" value={rdvEmail} onChange={(e) => setRdvEmail(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Objet du rendez-vous *</label>
                <input required value={rdvPurpose} onChange={(e) => setRdvPurpose(e.target.value)} placeholder="Ex. Enrôlement biométrique / retrait d’acte" className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
            </div>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#052014] text-white text-xs font-semibold rounded-sm hover:bg-[#0E6F40] disabled:opacity-50 cursor-pointer">
              <CalendarClock className="w-3.5 h-3.5" />
              {busy ? 'Enregistrement…' : 'Demander ce rendez-vous'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014]">
              Mes rendez-vous ({appointments.length})
            </h4>
            {appointments.length === 0 ? (
              <p className="text-xs text-[#5B6F65]">Aucun rendez-vous enregistré.</p>
            ) : (
              <div className="divide-y divide-[#ECF0ED]">
                {appointments.map((r) => (
                  <div key={r.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#B84600]">{r.referenceCode}</span>
                      <span className="font-semibold text-[#052014]">{APPOINTMENT_STATUS_LABELS[r.status]}</span>
                    </div>
                    <p className="font-semibold text-[#052014]">{r.serviceName} · {r.region}</p>
                    <p className="text-[#4F6359]">{r.date} ({r.slot}) — {r.purpose}</p>
                    {r.adminNote && <p className="text-[#0E6F40] text-[11px]">Note : {r.adminNote}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* C. RÉCLAMATIONS CITOYENNES */}
      {subTab === 'reclamations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateComplaint} className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
              Signaler une réclamation
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Ministère concerné *</label>
                <select value={compMinistryId} onChange={(e) => setCompMinistryId(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {ministries.map((m) => <option key={m.id} value={m.id}>{m.acronym} — {m.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Catégorie</label>
                <select value={compCategory} onChange={(e) => setCompCategory(e.target.value as CitizenComplaint['category'])} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  <option value="retard">Retard de traitement</option>
                  <option value="erreur_dossier">Erreur sur un dossier / acte</option>
                  <option value="document_manquant">Document manquant</option>
                  <option value="accueil">Accueil / orientation</option>
                  <option value="autre">Autre</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Référence dossier (optionnel)</label>
                <input value={compAppRef} onChange={(e) => setCompAppRef(e.target.value)} placeholder="GOV360-..." className="w-full border border-[#C2CCC5] px-3 py-2 font-mono rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Votre nom *</label>
                <input required value={compName} onChange={(e) => setCompName(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Votre e-mail *</label>
                <input required type="email" value={compEmail} onChange={(e) => setCompEmail(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Objet *</label>
                <input required value={compSubject} onChange={(e) => setCompSubject(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Description détaillée *</label>
                <textarea required minLength={10} rows={3} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
            </div>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#052014] text-white text-xs font-semibold rounded-sm hover:bg-[#0E6F40] disabled:opacity-50 cursor-pointer">
              <Send className="w-3.5 h-3.5" />
              {busy ? 'Envoi…' : 'Transmettre la réclamation'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014]">
              Suivi de mes réclamations ({complaints.length})
            </h4>
            {complaints.length === 0 ? (
              <p className="text-xs text-[#5B6F65]">Aucune réclamation enregistrée.</p>
            ) : (
              <div className="divide-y divide-[#ECF0ED]">
                {complaints.map((c) => (
                  <div key={c.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#B84600]">{c.referenceCode}</span>
                      <span className="font-semibold text-[#052014]">{COMPLAINT_STATUS_LABELS[c.status]}</span>
                    </div>
                    <p className="font-semibold text-[#052014]">{c.subject}</p>
                    <p className="text-[#4F6359]">{c.description}</p>
                    {c.adminResponse && (
                      <p className="bg-[#E6F4EC] border border-[#0E6F40]/20 p-2 text-[#0B3D26] rounded-sm mt-1">
                        <strong>Réponse officielle :</strong> {c.adminResponse}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* D. FILE D'ATTENTE & TICKETS ÉLECTRONIQUES */}
      {subTab === 'file' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleTakeTicket} className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#052014]">
              Prendre un ticket électronique
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#052014] mb-1">Ministère / administration *</label>
                <select value={tktMinistryId} onChange={(e) => setTktMinistryId(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {ministries.map((m) => <option key={m.id} value={m.id}>{m.acronym} — {m.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Guichet / service *</label>
                <input required value={tktService} onChange={(e) => setTktService(e.target.value)} placeholder="Ex. Retrait d’actes" className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Région</label>
                <select value={tktRegion} onChange={(e) => setTktRegion(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm">
                  {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Votre nom *</label>
                <input required value={tktName} onChange={(e) => setTktName(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
              <div>
                <label className="block font-semibold text-[#052014] mb-1">Votre e-mail *</label>
                <input required type="email" value={tktEmail} onChange={(e) => setTktEmail(e.target.value)} className="w-full border border-[#C2CCC5] px-3 py-2 rounded-sm" />
              </div>
            </div>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#052014] text-white text-xs font-semibold rounded-sm hover:bg-[#0E6F40] disabled:opacity-50 cursor-pointer">
              <Ticket className="w-3.5 h-3.5" />
              {busy ? 'Génération…' : 'Obtenir mon ticket'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-[#DCE2DE] p-6 rounded-sm space-y-4">
            <h4 className="font-serif-display text-xl font-semibold text-[#052014]">
              Mes tickets actifs ({tickets.length})
            </h4>
            {tickets.length === 0 ? (
              <p className="text-xs text-[#5B6F65]">Aucun ticket généré.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tickets.map((t) => (
                  <div key={t.id} className="border border-[#DCE2DE] bg-[#FAFBFA] p-4 rounded-sm space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-lg font-bold text-[#052014]">{t.ticketCode}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B84600]">
                        {TICKET_STATUS_LABELS[t.status]}
                      </span>
                    </div>
                    <p className="font-medium text-[#052014]">{t.serviceName}</p>
                    <p className="text-[#5B6F65]">{t.region} · Position #{t.position} (~{t.estimatedWaitMin} min)</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
