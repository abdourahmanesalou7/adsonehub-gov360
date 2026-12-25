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
  const textAccentClass = isLight ? 'text-[#F07218]' : 'text-[#E05A00]';
  const frameClass = isLight
    ? 'bg-white border border-white/80 shadow-[0_2px_10px_rgba(0,0,0,0.18)]'
    : 'bg-white border border-[#DCE4DF] shadow-[0_1px_2px_rgba(11,61,38,0.06)]';

  const imgBox =
    size === 'sm'
      ? 'w-8 h-7 px-1 py-0.5'
      : size === 'lg'
      ? 'w-14 h-12 px-1.5 py-1'
      : 'w-11 h-9 px-1 py-0.5';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-sm overflow-hidden shrink-0 ${frameClass} ${imgBox}`}
      >
        <img
          src="/assets/aistudio/image_6f3b22af.png"
          alt="Armoiries — République du Niger"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </span>
      {showText && (
        <span
          className={`font-semibold tracking-[0.06em] ${textPrimaryClass} ${
            size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[15px]'
          }`}
        >
          ADS <span className={`font-semibold ${textAccentClass}`}>GOV360</span>
        </span>
      )}
    </span>
  );
}
