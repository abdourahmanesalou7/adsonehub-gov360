interface Gov360LogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export function Gov360Logo({
  variant = 'dark',
  size = 'md',
  showText = true,
}: Gov360LogoProps) {
  const isLight = variant === 'light';
  const textPrimaryClass = isLight ? 'text-white' : 'text-[#0B3D26]';
  const textAccentClass = isLight ? 'text-[#F07218]' : 'text-[#C84C00]';
  const frameClass = isLight
    ? 'bg-white border border-[#E5D7BC]/80 shadow-[0_4px_14px_rgba(0,0,0,0.22)]'
    : 'bg-white border border-[#DCE2DE] shadow-[0_2px_6px_rgba(6,38,24,0.06)]';

  const imgBox =
    size === 'sm'
      ? 'w-8 h-7 px-1 py-0.5'
      : size === 'lg'
      ? 'w-14 h-12 px-1.5 py-1'
      : 'w-11 h-9 px-1.5 py-0.5';

  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-sm overflow-hidden shrink-0 ${frameClass} ${imgBox}`}
      >
        <img
          src="/assets/aistudio/image_6f3b22af.png"
          alt="Armoiries de la République du Niger"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </span>
      {showText && (
        <span
          className={`font-sans font-bold tracking-[0.11em] ${textPrimaryClass} ${
            size === 'sm' ? 'text-[13px]' : size === 'lg' ? 'text-xl' : 'text-[14px]'
          }`}
        >
          ADS <span className={textAccentClass}>GOV360</span>
        </span>
      )}
    </span>
  );
}
