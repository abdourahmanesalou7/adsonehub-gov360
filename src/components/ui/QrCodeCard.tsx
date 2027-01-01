import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck } from 'lucide-react';

interface QrCodeCardProps {
  value: string;
  label?: string;
  size?: number;
}

export function QrCodeCard({ value, label = 'Vérification QR', size = 112 }: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#052014', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) return null;

  return (
    <div className="inline-flex flex-col items-center gap-1.5 bg-white border border-[#DCE2DE] p-2.5 rounded-sm shrink-0">
      <img
        src={dataUrl}
        alt={`Code QR de vérification ${value}`}
        width={size}
        height={size}
        className="block rounded-[2px]"
      />
      <p className="inline-flex items-center gap-1 text-[10px] font-mono text-[#3F5349]">
        <ShieldCheck className="w-3 h-3 text-[#0E6F40]" />
        <span>{label}</span>
      </p>
    </div>
  );
}
