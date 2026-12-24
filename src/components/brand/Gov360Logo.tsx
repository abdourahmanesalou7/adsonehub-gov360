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
  const strokePrimary = variant === 'light' ? '#F8F6F1' : '#0B1F3A';
  const strokeGold = '#B08D57';
  const nodeGreen = '#1F6E4A';
  const textClass = variant === 'light' ? 'text-[#F8F6F1]' : 'text-[#0B1F3A]';

  const dim = size === 'sm' ? 28 : size === 'lg' ? 44 : 34;

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Anneau extérieur 360° ouvert — vision globale */}
        <path
          d="M20 4C11.163 4 4 11.163 4 20C4 28.837 11.163 36 20 36C27.18 36 33.258 31.269 35.284 24.75"
          stroke={strokePrimary}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Arc d'accent or — gouvernance et prestige */}
        <path
          d="M25.75 5.06C31.34 7.25 35.42 12.42 35.94 18.65"
          stroke={strokeGold}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Grille / étoile géométrique d'interconnexion */}
        <circle cx="20" cy="20" r="7.5" stroke={strokePrimary} strokeWidth="1.5" opacity="0.85" />
        <line x1="20" y1="9.5" x2="20" y2="30.5" stroke={strokePrimary} strokeWidth="1.2" opacity="0.4" />
        <line x1="9.5" y1="20" x2="30.5" y2="20" stroke={strokePrimary} strokeWidth="1.2" opacity="0.4" />
        {/* Nœud central intelligence */}
        <circle cx="20" cy="20" r="2.7" fill={strokeGold} />
        {/* Nœud citoyen / ancrage territorial */}
        <circle cx="35.3" cy="24.5" r="2.3" fill={nodeGreen} />
      </svg>
      {showText && (
        <span
          className={`font-semibold tracking-[0.06em] ${textClass} ${
            size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[15px]'
          }`}
        >
          ADS <span className="font-normal text-[#B08D57]">GOV360</span>
        </span>
      )}
    </span>
  );
}
