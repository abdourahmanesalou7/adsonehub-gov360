import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Search,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  ApplicationStatus,
  CitizenApplication,
} from '../../types/domain';
import { APPLICATION_STATUS_META, PAYMENT_METHOD_META } from '../../i18n/locales';
import { fetchApplications, updateApplicationStatus } from '../../lib/api';

interface AdminApplicationsPanelProps {
  ctx: ActiveSessionContext;
}

export function AdminApplicationsPanel({ ctx }: AdminApplicationsPanelProps) {
  const [items, setItems] = useState<CitizenApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [selected, setSelected] = useState<CitizenApplication | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canProcess =
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchApplications(ctx);
      setItems(res.applications);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur chargement des demandes.',
      });
    } finally {
      setLoading(false);
    }
  }, [ctx]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        return `${a.referenceCode} ${a.typeTitle} ${a.applicant.fullName} ${a.applicant.email}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [items, query, statusFilter]);

  const runTransition = async (target: ApplicationStatus) => {
    if (!selected) return;
    if ((target === 'complement_requis' || target === 'rejetee') && !actionNote.trim()) {
      setFeedback({
        type: 'err',
        text: 'Veuillez saisir un motif explicite avant de demander un complément ou rejeter.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await updateApplicationStatus(ctx, selected.id, target, actionNote.trim());
      setSelected(res.application);
      setActionNote('');
      setFeedback({
        type: 'ok',
        text: `Demande ${res.application.referenceCode} mise à jour → ${APPLICATION_STATUS_META[target].short}.`,
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Transition refusée.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#EFEBE1]">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#0B1F3A] flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#B08D57]" />
            Instruction des demandes citoyennes
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Périmètre isolé automatiquement selon votre ministère et votre niveau d&apos;habilitation.
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#475569]">
          {filtered.length} dossier(s) visible(s)
        </span>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 text-xs font-medium border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#EAF3EE] border-[#1F6E4A]/25 text-[#1F6E4A]'
              : 'bg-[#FEE2E2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher référence, nom, démarche…"
            className="w-full bg-white border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs rounded-sm"
          />
        </div>
        <select
          aria-label="Filtrer par statut"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
          className="bg-white border border-[#CBD5E1] px-3 py-2 text-xs rounded-sm"
        >
          <option value="all">Tous les statuts</option>
          {(Object.keys(APPLICATION_STATUS_META) as ApplicationStatus[]).map((st) => (
            <option key={st} value={st}>
              {APPLICATION_STATUS_META[st].short}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#E2DCD0] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-xs text-[#64748B]">Chargement des demandes…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-xs text-[#64748B]">
            Aucune demande citoyenne dans votre périmètre ministériel actuel.
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-[#E2DCD0] bg-[#FCFBF8] text-[11px] font-semibold text-[#64748B]">
                <th className="py-3 px-4">Référence</th>
                <th className="py-3 px-4">Démarche</th>
                <th className="py-3 px-4">Demandeur</th>
                <th className="py-3 px-4">Quittance</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4 text-right">Instruction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE1]">
              {filtered.map((app) => {
                const st = APPLICATION_STATUS_META[app.status];
                return (
                  <tr key={app.id} className="hover:bg-[#FCFBF8]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0B1F3A]">
                      {app.referenceCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0B1F3A]">{app.typeTitle}</p>
                      <p className="text-[11px] text-[#64748B]">{app.ministryName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#0B1F3A]">{app.applicant.fullName}</p>
                      <p className="text-[11px] text-[#64748B]">{app.applicant.phone}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {app.payment ? (
                        <span className="text-[#1F6E4A]">{app.payment.receiptNumber}</span>
                      ) : (
                        <span className="text-[#92400E]">En attente</span>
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
                          setSelected(app);
                          setActionNote('');
                        }}
                        className="text-[#0B1F3A] font-semibold hover:text-[#93713E] cursor-pointer"
                      >
                        Examiner →
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal examen & décision */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2DCD0] w-full max-w-2xl rounded-sm p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EFEBE1]">
              <div>
                <p className="font-mono text-xs text-[#93713E]">{selected.referenceCode}</p>
                <h3 className="font-serif-display text-2xl font-semibold text-[#0B1F3A]">
                  {selected.typeTitle}
                </h3>
                <p className="text-xs text-[#64748B]">{selected.applicant.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F8F6F1] p-4 border border-[#E2DCD0]">
              <div>
                <p className="text-[#64748B]">Identité</p>
                <p className="font-medium text-[#0B1F3A]">
                  {selected.applicant.fullName} ({selected.applicant.nationality})
                </p>
                <p className="text-[#475569]">
                  Né(e) le {selected.applicant.birthDate} à {selected.applicant.birthPlace}
                </p>
                <p className="font-mono text-[#475569]">{selected.applicant.idNumber}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Paiement (démonstration)</p>
                {selected.payment ? (
                  <>
                    <p className="font-mono font-semibold text-[#1F6E4A]">
                      {selected.payment.receiptNumber}
                    </p>
                    <p className="text-[#475569]">
                      {selected.payment.amountXof.toLocaleString('fr-FR')} FCFA ·{' '}
                      {PAYMENT_METHOD_META[selected.payment.method].label}
                    </p>
                  </>
                ) : (
                  <p className="text-[#92400E] font-medium">Paiement non encore enregistré</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#0B1F3A]">Critères d&apos;éligibilité déclarés</p>
              <div className="border border-[#EFEBE1] divide-y divide-[#EFEBE1]">
                {Object.entries(selected.criteriaAnswers).map(([k, v]) => (
                  <div key={k} className="px-3 py-2 flex justify-between gap-4">
                    <span className="font-mono text-[#64748B]">{k}</span>
                    <span className="text-[#0B1F3A] text-right font-medium">
                      {typeof v === 'boolean' ? (v ? 'Confirmé' : 'Non') : String(v || '—')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#0B1F3A]">Pièces justificatives déclarées</p>
              <ul className="space-y-1">
                {selected.documentDeclarations.map((d) => (
                  <li key={d.docId} className="flex justify-between gap-2 border-b border-[#EFEBE1] pb-1">
                    <span className={d.provided ? 'text-[#0B1F3A]' : 'text-[#94A3B8]'}>
                      {d.provided ? '✓' : '○'} {d.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {d.referenceNumber || 'Sans réf.'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {canProcess ? (
              <div className="border-t border-[#EFEBE1] pt-4 space-y-3">
                <label className="block text-xs font-medium text-[#0B1F3A]">
                  Observation / Motif (obligatoire pour complément ou rejet)
                </label>
                <textarea
                  rows={2}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="Précisez la consigne au citoyen ou la justification de décision…"
                  className="w-full border border-[#CBD5E1] px-3 py-2 text-xs rounded-sm bg-[#FCFBF8]"
                />
                <div className="flex flex-wrap gap-2">
                  {(selected.status === 'payee_demo' || selected.status === 'complement_requis') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransition('en_instruction')}
                      className="px-3.5 py-2 bg-[#16325C] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      Passer en instruction
                    </button>
                  )}
                  {(selected.status === 'payee_demo' || selected.status === 'en_instruction') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransition('complement_requis')}
                      className="px-3.5 py-2 bg-[#92400E] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      Demander un complément
                    </button>
                  )}
                  {selected.status === 'en_instruction' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransition('approuvee')}
                      className="px-3.5 py-2 bg-[#1F6E4A] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      Approuver
                    </button>
                  )}
                  {(selected.status === 'en_instruction' || selected.status === 'approuvee') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransition('prete_au_retrait')}
                      className="px-3.5 py-2 bg-[#0B1F3A] text-[#F8F6F1] text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      Marquer prête au retrait
                    </button>
                  )}
                  {selected.status !== 'prete_au_retrait' && selected.status !== 'rejetee' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransition('rejetee')}
                      className="px-3.5 py-2 bg-[#991B1B] text-white text-xs font-semibold rounded-sm cursor-pointer disabled:opacity-50"
                    >
                      Rejeter
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#64748B] border-t border-[#EFEBE1] pt-3">
                Basculez sur le rôle « Validateur », « Admin ministériel » ou « Superadministrateur »
                pour instruire et décider sur ce dossier.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
