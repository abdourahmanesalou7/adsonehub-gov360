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
  ownerEmail?: string;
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
  ownerEmail,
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
  const previewUrl = uploadedFile
    ? buildUploadPreviewUrl(ctx, uploadedFile.id, {
        email: ownerEmail,
        previewToken: uploadedFile.previewToken,
      })
    : '';
  const isImage = uploadedFile?.mimeType.startsWith('image/');

  return (
    <div
      className={`border transition-colors ${
        analysis?.recommendedVerdict === 'rejet_suggere'
          ? 'border-[#DC2626]/35 bg-[#FEF2F2]/30'
          : uploadedFile?.humanValidationStatus === 'valide_humain'
          ? 'border-[#0E8A4E]/35 bg-[#E6F4EC]/25'
          : uploadedFile
          ? 'border-[#E05A00]/50 bg-white'
          : 'border-[#DCE4DF] bg-[#FFFFFF]'
      } ${compact ? 'p-4' : 'p-5'} space-y-4`}
    >
      {/* Top row: Label + Human Status + Reference input */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="space-y-1 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-[#0B3D26]">{label}</h4>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-sm ${
                required
                  ? 'bg-[#EEF3F0] text-[#991B1B]'
                  : 'bg-[#F1F5F9] text-[#5C6F65]'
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
          {notes && <p className="text-[11px] text-[#5C6F65]">{notes}</p>}
        </div>

        <input
          type="text"
          value={referenceNumber}
          onChange={(e) => onReferenceChange(e.target.value)}
          placeholder="N° de pièce (optionnel)"
          className="md:w-52 border border-[#C5D1C9] bg-white px-2.5 py-1.5 text-xs rounded-sm font-mono text-[#0B3D26] focus:outline-none focus:border-[#E05A00]"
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
        <div className="border border-dashed border-[#E05A00] bg-[#F7FAF8] p-6 flex flex-col items-center justify-center text-center gap-2">
          <Loader2 className="w-5 h-5 text-[#E05A00] animate-spin" />
          <p className="text-xs font-semibold text-[#0B3D26]">
            Téléversement sécurisé & pré-analyse automatique en cours…
          </p>
          <p className="text-[11px] text-[#5C6F65]">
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
              ? 'border-[#E05A00] bg-[#F7FAF8]'
              : 'border-[#C5D1C9] bg-white hover:border-[#0B3D26] hover:bg-[#FFFFFF]'
          }`}
        >
          <Upload className="w-5 h-5 text-[#C24A00] mx-auto mb-2" />
          <p className="text-xs font-semibold text-[#0B3D26]">
            Glissez votre fichier ici ou cliquez pour téléverser
          </p>
          <p className="text-[11px] text-[#5C6F65] mt-1">
            Formats acceptés : PDF, JPG, PNG, WebP · 5 Mo max · Pré-analyse automatique instantanée
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Attached File Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F7FAF8] border border-[#DCE4DF] p-3">
            <div className="flex items-center gap-3 min-w-0">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={uploadedFile.originalName}
                  className="w-12 h-12 object-cover border border-[#C5D1C9] rounded-sm shrink-0 bg-white"
                />
              ) : (
                <div className="w-12 h-12 border border-[#C5D1C9] bg-white rounded-sm flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-[#0B3D26]" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0B3D26] truncate">
                  {uploadedFile.originalName}
                </p>
                <p className="text-[11px] text-[#5C6F65] font-mono">
                  {formatBytes(uploadedFile.sizeBytes)} · SHA-256{' '}
                  {uploadedFile.sha256.slice(0, 10)}…
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#C5D1C9] text-[#0B3D26] hover:border-[#0B3D26] rounded-sm cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                Aperçu
              </button>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-[#C5D1C9] text-[#0B3D26] hover:border-[#E05A00] rounded-sm cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Remplacer
              </button>
              {onRemove && (
                <button
                  type="button"
                  onClick={onRemove}
                  aria-label="Retirer ce fichier"
                  className="p-1.5 text-[#5C6F65] hover:text-[#991B1B] cursor-pointer"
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
                      'Le fichier est bien enregistré et sera examiné directement par le service instructeur.'}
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
            <div className="border border-[#DCE4DF] bg-[#FFFFFF] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EEF3F0]">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B3D26]">
                  <Sparkles className="w-3.5 h-3.5 text-[#E05A00]" />
                  <span>Pré-analyse automatique · {analysis.detectedDocumentType}</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-sm ${verdictMeta.surfaceClass} ${verdictMeta.textClass}`}
                >
                  {verdictMeta.label}
                </span>
              </div>

              <p className="text-xs text-[#24362D] leading-relaxed">{analysis.summary}</p>

              {/* Compact scores */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] text-[#5C6F65] mb-1">
                    <span>Lisibilité visuelle</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B3D26]">
                      {analysis.legibilityScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#DCE4DF] overflow-hidden rounded-full">
                    <div
                      className={`h-full transition-all ${
                        analysis.legibilityScore >= 75
                          ? 'bg-[#0E8A4E]'
                          : analysis.legibilityScore >= 50
                          ? 'bg-[#E05A00]'
                          : 'bg-[#991B1B]'
                      }`}
                      style={{ width: `${analysis.legibilityScore}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[#5C6F65] mb-1">
                    <span>Complétude apparente</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B3D26]">
                      {analysis.completenessScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#DCE4DF] overflow-hidden rounded-full">
                    <div
                      className={`h-full transition-all ${
                        analysis.completenessScore >= 75
                          ? 'bg-[#0E8A4E]'
                          : analysis.completenessScore >= 50
                          ? 'bg-[#E05A00]'
                          : 'bg-[#991B1B]'
                      }`}
                      style={{ width: `${analysis.completenessScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Extracted fields */}
              {analysis.extractedFields.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 border-t border-[#EEF3F0] text-[11px]">
                  {analysis.extractedFields.slice(0, 6).map((f, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <span className="text-[#5C6F65] truncate">{f.label}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#0B3D26] text-right truncate max-w-[60%]">
                        <span className="truncate">{f.value}</span>
                        {f.matchesApplicant === 'oui' && (
                          <CheckCircle2 className="w-3 h-3 text-[#0E8A4E] shrink-0" />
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
                <ul className="space-y-1 pt-2 border-t border-[#EEF3F0]">
                  {analysis.anomalies.map((anom, idx) => (
                    <li
                      key={idx}
                      className={`text-[11px] flex items-start gap-1.5 ${
                        anom.severity === 'critique'
                          ? 'text-[#991B1B]'
                          : anom.severity === 'attention'
                          ? 'text-[#92400E]'
                          : 'text-[#41544A]'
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

              <p className="text-[10px] text-[#5C6F65] flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-3 h-3 text-[#0E8A4E] shrink-0" />
                Résultat indicatif : la validation définitive de cette pièce relève du service instructeur habilité.
              </p>
            </div>
          ) : null}

          {uploadedFile.humanValidationNote && (
            <div
              className={`px-3 py-2 text-xs border ${
                uploadedFile.humanValidationStatus === 'refuse_humain'
                  ? 'bg-[#FEE2E2]/60 border-[#DC2626]/25 text-[#991B1B]'
                  : 'bg-[#E6F4EC]/60 border-[#0E8A4E]/25 text-[#0E8A4E]'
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#062819]/75 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#DCE4DF] w-full max-w-3xl max-h-[90vh] flex flex-col rounded-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-[#DCE4DF] flex items-center justify-between bg-[#FFFFFF]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0B3D26] truncate">
                  {uploadedFile.originalName}
                </p>
                <p className="text-[11px] text-[#5C6F65] font-mono">
                  {uploadedFile.mimeType} · {formatBytes(uploadedFile.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 text-[#5C6F65] hover:text-[#0B3D26] cursor-pointer"
                aria-label="Fermer l’aperçu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[#F7FAF8] flex items-center justify-center min-h-[420px]">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={uploadedFile.originalName}
                  className="max-w-full max-h-[72vh] object-contain border border-[#C5D1C9] bg-white"
                />
              ) : (
                <iframe
                  title={uploadedFile.originalName}
                  src={previewUrl}
                  className="w-full h-[72vh] border border-[#C5D1C9] bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
