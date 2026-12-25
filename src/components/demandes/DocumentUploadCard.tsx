import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActiveSessionContext,
  UploadedDocumentFile,
} from '../../types/domain';
import {
  DOCUMENT_AI_VERDICT_META,
  DOCUMENT_HUMAN_STATUS_META,
} from '../../i18n/locales';
import { buildUploadPreviewUrl } from '../../lib/api';

const ACCEPTED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',').pop() || '' : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

interface DocumentUploadCardProps {
  ctx: ActiveSessionContext;
  docId: string;
  label: string;
  required: boolean;
  notes?: string;
  referenceNumber: string;
  onReferenceChange: (val: string) => void;
  uploadedFile?: UploadedDocumentFile;
  uploading: boolean;
  onFileSelected: (file: File) => void;
  onRemove?: () => void;
  onReanalyze?: () => void;
  compact?: boolean;
}

export function DocumentUploadCard({
  ctx,
  label,
  required,
  notes,
  referenceNumber,
  onReferenceChange,
  uploadedFile,
  uploading,
  onFileSelected,
  onRemove,
  onReanalyze,
  compact = false,
}: DocumentUploadCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const validateAndEmit = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;
    if (!ACCEPTED_MIME.includes(file.type)) {
      setLocalError('Format refusé. Sélectionnez un fichier PDF, JPG, PNG ou WebP.');
      return;
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      setLocalError('Taille invalide. Maximum autorisé : 5 Mo.');
      return;
    }
    onFileSelected(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    validateAndEmit(e.dataTransfer.files?.[0]);
  };

  const analysis = uploadedFile?.analysis;
  const verdictMeta = analysis ? DOCUMENT_AI_VERDICT_META[analysis.recommendedVerdict] : null;
  const humanMeta = uploadedFile
    ? DOCUMENT_HUMAN_STATUS_META[uploadedFile.humanValidationStatus]
    : null;
  const previewUrl = uploadedFile ? buildUploadPreviewUrl(ctx, uploadedFile.id) : '';
  const isImage = uploadedFile?.mimeType.startsWith('image/');

  return (
    <div
      className={`border transition-colors ${
        analysis?.recommendedVerdict === 'rejet_suggere'
          ? 'border-[#DC2626]/35 bg-[#FEF2F2]/30'
          : uploadedFile?.humanValidationStatus === 'valide_humain'
          ? 'border-[#1F6E4A]/35 bg-[#EAF3EE]/25'
          : uploadedFile
          ? 'border-[#B08D57]/50 bg-white'
          : 'border-[#E2DCD0] bg-[#FCFBF8]'
      } ${compact ? 'p-4' : 'p-5'} space-y-4`}
    >
      {/* Top row: Label + Human Status + Reference input */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="space-y-1 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-[#0B1F3A]">{label}</h4>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-sm ${
                required
                  ? 'bg-[#EFEBE1] text-[#991B1B]'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {required ? 'Obligatoire' : 'Facultative'}
            </span>
            {humanMeta && (
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-sm ${humanMeta.surfaceClass} ${humanMeta.textClass}`}
              >
                {humanMeta.short}
              </span>
            )}
          </div>
          {notes && <p className="text-[11px] text-[#64748B]">{notes}</p>}
        </div>

        <input
          type="text"
          value={referenceNumber}
          onChange={(e) => onReferenceChange(e.target.value)}
          placeholder="N° de pièce (optionnel)"
          className="md:w-52 border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs rounded-sm font-mono text-[#0B1F3A] focus:outline-none focus:border-[#B08D57]"
        />
      </div>

      {/* Upload / Dropzone */}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          validateAndEmit(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {uploading ? (
        <div className="border border-dashed border-[#B08D57] bg-[#F8F6F1] p-6 flex flex-col items-center justify-center text-center gap-2">
          <Loader2 className="w-5 h-5 text-[#B08D57] animate-spin" />
          <p className="text-xs font-semibold text-[#0B1F3A]">
            Téléversement sécurisé & pré-analyse automatique en cours…
          </p>
          <p className="text-[11px] text-[#64748B]">
            Vérification d&apos;intégrité, lisibilité et concordance avec votre identité déclarée.
          </p>
        </div>
      ) : !uploadedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`border border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-[#B08D57] bg-[#F8F6F1]'
              : 'border-[#CBD5E1] bg-white hover:border-[#0B1F3A] hover:bg-[#FCFBF8]'
          }`}
        >
          <Upload className="w-5 h-5 text-[#93713E] mx-auto mb-2" />
          <p className="text-xs font-semibold text-[#0B1F3A]">
            Glissez votre fichier ici ou cliquez pour téléverser
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Formats acceptés : PDF, JPG, PNG, WebP · 5 Mo max · Pré-analyse automatique instantanée
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Attached File Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8F6F1] border border-[#E2DCD0] p-3">
            <div className="flex items-center gap-3 min-w-0">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={uploadedFile.originalName}
                  className="w-12 h-12 object-cover border border-[#CBD5E1] rounded-sm shrink-0 bg-white"
                />
              ) : (
                <div className="w-12 h-12 border border-[#CBD5E1] bg-white rounded-sm flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-[#0B1F3A]" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0B1F3A] truncate">
                  {uploadedFile.originalName}
                </p>
                <p className="text-[11px] text-[#64748B] font-mono">
                  {formatBytes(uploadedFile.sizeBytes)} · SHA-256{' '}
                  {uploadedFile.sha256.slice(0, 10)}…
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#CBD5E1] text-[#0B1F3A] hover:border-[#0B1F3A] rounded-sm cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                Aperçu
              </button>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#CBD5E1] text-[#0B1F3A] hover:border-[#B08D57] rounded-sm cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Remplacer
              </button>
              {onRemove && (
                <button
                  type="button"
                  onClick={onRemove}
                  aria-label="Retirer ce fichier"
                  className="p-1.5 text-[#64748B] hover:text-[#991B1B] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Automatic AI Analysis Report */}
          {uploadedFile.analysisStatus === 'erreur' ? (
            <div className="bg-[#FEF3C7]/70 border border-[#D97706]/30 p-3.5 text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Pré-analyse automatique indisponible</p>
                  <p className="text-[11px] mt-0.5">
                    {uploadedFile.analysisError ||
                      'Le fichier est bien enregistré et pourra être examiné directement par un agent humain.'}
                  </p>
                </div>
              </div>
              {onReanalyze && (
                <button
                  type="button"
                  onClick={onReanalyze}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-[#D97706]/40 text-[#92400E] text-[11px] font-semibold rounded-sm cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Réessayer
                </button>
              )}
            </div>
          ) : analysis && verdictMeta ? (
            <div className="border border-[#E2DCD0] bg-[#FCFBF8] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFEBE1]">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A]">
                  <Sparkles className="w-3.5 h-3.5 text-[#B08D57]" />
                  <span>Pré-analyse automatique · {analysis.detectedDocumentType}</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-sm ${verdictMeta.surfaceClass} ${verdictMeta.textClass}`}
                >
                  {verdictMeta.label}
                </span>
              </div>

              <p className="text-xs text-[#334155] leading-relaxed">{analysis.summary}</p>

              {/* Compact scores */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                    <span>Lisibilité visuelle</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                      {analysis.legibilityScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#E2DCD0] overflow-hidden rounded-full">
                    <div
                      className={`h-full transition-all ${
                        analysis.legibilityScore >= 75
                          ? 'bg-[#1F6E4A]'
                          : analysis.legibilityScore >= 50
                          ? 'bg-[#B08D57]'
                          : 'bg-[#991B1B]'
                      }`}
                      style={{ width: `${analysis.legibilityScore}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                    <span>Complétude apparente</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                      {analysis.completenessScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#E2DCD0] overflow-hidden rounded-full">
                    <div
                      className={`h-full transition-all ${
                        analysis.completenessScore >= 75
                          ? 'bg-[#1F6E4A]'
                          : analysis.completenessScore >= 50
                          ? 'bg-[#B08D57]'
                          : 'bg-[#991B1B]'
                      }`}
                      style={{ width: `${analysis.completenessScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Extracted fields */}
              {analysis.extractedFields.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 border-t border-[#EFEBE1] text-[11px]">
                  {analysis.extractedFields.slice(0, 6).map((f, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] truncate">{f.label}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#0B1F3A] text-right truncate max-w-[60%]">
                        <span className="truncate">{f.value}</span>
                        {f.matchesApplicant === 'oui' && (
                          <CheckCircle2 className="w-3 h-3 text-[#1F6E4A] shrink-0" />
                        )}
                        {f.matchesApplicant === 'non' && (
                          <AlertCircle className="w-3 h-3 text-[#991B1B] shrink-0" />
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Anomalies */}
              {analysis.anomalies.length > 0 && (
                <ul className="space-y-1 pt-2 border-t border-[#EFEBE1]">
                  {analysis.anomalies.map((anom, idx) => (
                    <li
                      key={idx}
                      className={`text-[11px] flex items-start gap-1.5 ${
                        anom.severity === 'critique'
                          ? 'text-[#991B1B]'
                          : anom.severity === 'attention'
                          ? 'text-[#92400E]'
                          : 'text-[#475569]'
                      }`}
                    >
                      {anom.severity === 'critique' ? (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : anom.severity === 'attention' ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      )}
                      <span>{anom.message}</span>
                    </li>
                  ))}
                </ul>
              )}

              <p className="text-[10px] text-[#64748B] flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-3 h-3 text-[#1F6E4A] shrink-0" />
                Résultat indicatif : la validation finale de cette pièce reste obligatoirement humaine.
              </p>
            </div>
          ) : null}

          {uploadedFile.humanValidationNote && (
            <div
              className={`px-3 py-2 text-xs border ${
                uploadedFile.humanValidationStatus === 'refuse_humain'
                  ? 'bg-[#FEE2E2]/60 border-[#DC2626]/25 text-[#991B1B]'
                  : 'bg-[#EAF3EE]/60 border-[#1F6E4A]/25 text-[#1F6E4A]'
              }`}
            >
              <strong>Décision agent ({uploadedFile.humanValidatedBy}) :</strong>{' '}
              {uploadedFile.humanValidationNote}
            </div>
          )}
        </div>
      )}

      {localError && (
        <p className="text-xs text-[#991B1B] flex items-center gap-1.5" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {localError}
        </p>
      )}

      {/* Preview Modal */}
      {previewOpen && uploadedFile && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#071527]/75 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2DCD0] w-full max-w-3xl max-h-[90vh] flex flex-col rounded-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-[#E2DCD0] flex items-center justify-between bg-[#FCFBF8]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0B1F3A] truncate">
                  {uploadedFile.originalName}
                </p>
                <p className="text-[11px] text-[#64748B] font-mono">
                  {uploadedFile.mimeType} · {formatBytes(uploadedFile.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0B1F3A] cursor-pointer"
                aria-label="Fermer l’aperçu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[#F8F6F1] flex items-center justify-center min-h-[420px]">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={uploadedFile.originalName}
                  className="max-w-full max-h-[72vh] object-contain border border-[#CBD5E1] bg-white"
                />
              ) : (
                <iframe
                  title={uploadedFile.originalName}
                  src={previewUrl}
                  className="w-full h-[72vh] border border-[#CBD5E1] bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
