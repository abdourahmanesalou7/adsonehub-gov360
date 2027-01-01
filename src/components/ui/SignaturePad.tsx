import { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Upload } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  value?: string;
  onChange: (dataUrl: string | null) => void;
  inkColor?: string;
}

export function SignaturePad({
  label,
  value,
  onChange,
  inkColor = '#112E78',
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [selectedInk, setSelectedInk] = useState(inkColor);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [mode]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = selectedInk;
    ctx.lineWidth = 2.6;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange(dataUrl);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Format accepté : PNG (fond transparent recommandé), JPG ou WebP.');
      return;
    }
    if (file.size > 400 * 1024) {
      setUploadError('Taille maximale autorisée : 400 Ko.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#3F5349]">
          {label}
        </label>
        <div className="inline-flex bg-[#ECF0ED] border border-[#DCE2DE] p-0.5 rounded-sm text-[11px]">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 font-semibold rounded-sm cursor-pointer transition-colors ${
              mode === 'draw' ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]' : 'text-[#5B6F65]'
            }`}
          >
            <PenTool className="w-3 h-3" />
            Signer
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 font-semibold rounded-sm cursor-pointer transition-colors ${
              mode === 'upload' ? 'bg-white text-[#052014] shadow-[var(--shadow-subtle)]' : 'text-[#5B6F65]'
            }`}
          >
            <Upload className="w-3 h-3" />
            Importer
          </button>
        </div>
      </div>

      {mode === 'draw' ? (
        <div className="space-y-2">
          <div className="relative bg-[#FCFBF7] border border-[#C2CCC5] rounded-sm overflow-hidden">
            <canvas
              ref={canvasRef}
              width={520}
              height={160}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-[120px] touch-none cursor-crosshair block"
            />
            {!hasStroke && !value && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#8FA096] italic">
                Tracez votre signature ici avec la souris ou le doigt
              </p>
            )}
            <div className="pointer-events-none absolute bottom-5 left-8 right-8 border-b border-dashed border-[#C9BFA4]" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="text-[#5B6F65]">Encre :</span>
              {[
                { color: '#112E78', name: 'Bleu officiel' },
                { color: '#111D17', name: 'Noir' },
                { color: '#0B3D26', name: 'Vert État' },
              ].map((ink) => (
                <button
                  key={ink.color}
                  type="button"
                  title={ink.name}
                  onClick={() => setSelectedInk(ink.color)}
                  className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                    selectedInk === ink.color ? 'scale-110 ring-2 ring-offset-1 ring-[#052014]' : 'border-[#C2CCC5]'
                  }`}
                  style={{ backgroundColor: ink.color }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={clearCanvas}
              className="inline-flex items-center gap-1 text-[#5B6F65] hover:text-[#991B1B] font-medium cursor-pointer"
            >
              <Eraser className="w-3 h-3" />
              Effacer
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#FCFBF7] border border-dashed border-[#C2CCC5] rounded-sm p-4 space-y-2">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="block w-full text-xs text-[#3F5349] file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border file:border-[#052014] file:bg-white file:text-xs file:font-semibold file:text-[#052014] hover:file:bg-[#ECF0ED] file:cursor-pointer"
          />
          <p className="text-[11px] text-[#5B6F65]">
            Image PNG transparente recommandée (JPG/WebP acceptés, max 400 Ko).
          </p>
          {uploadError && <p className="text-[11px] text-[#991B1B] font-medium">{uploadError}</p>}
        </div>
      )}

      {value && (
        <div className="flex items-center justify-between gap-3 bg-white border border-[#DCE2DE] rounded-sm px-3.5 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={value}
              alt="Aperçu de la signature"
              className="h-9 max-w-[140px] object-contain"
            />
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0E6F40]">
              Signature enregistrée
            </span>
          </div>
          <button
            type="button"
            onClick={clearCanvas}
            className="text-[11px] font-medium text-[#991B1B] hover:underline cursor-pointer shrink-0"
          >
            Retirer
          </button>
        </div>
      )}
    </div>
  );
}
