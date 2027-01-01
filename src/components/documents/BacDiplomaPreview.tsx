import { ShieldCheck } from 'lucide-react';

export interface BacDiplomaPreviewProps {
  numero?: string;
  serie?: string;
  deliberationDate?: string;
  holderName?: string;
  birthDate?: string;
  birthPlace?: string;
  registrationNumber?: string;
  issuedDate?: string;
  directorTitle?: string;
  directorName?: string;
  directorSignatureDataUrl?: string;
  ministerTitle?: string;
  ministerName?: string;
  ministerSignatureDataUrl?: string;
  verificationCode?: string;
  compact?: boolean;
}

const SERIE_LABELS: Record<string, string> = {
  A4: 'A4 (LETTRES ET PHILOSOPHIE)',
  A8: 'A8 (LETTRES ET LANGUES)',
  C: 'C (MATHÉMATIQUES ET PHYSIQUE)',
  D: 'D (MATHÉMATIQUES ET SCIENCES DE LA VIE ET DE LA TERRE)',
  E: 'E (MATHÉMATIQUES ET TECHNIQUE)',
  G1: 'G1 (SECRÉTARIAT / TECHNIQUES ADMINISTRATIVES)',
  G2: 'G2 (COMPTABILITÉ / GESTION)',
  G3: 'G3 (COMMERCE)',
  F1: 'F1 (CONSTRUCTION MÉCANIQUE)',
  F2: 'F2 (ÉLECTRONIQUE)',
  F3: 'F3 (ÉLECTROTECHNIQUE)',
  F4: 'F4 (GÉNIE CIVIL)',
};

export function BacDiplomaPreview({
  numero = '61261',
  serie = 'D',
  deliberationDate = '30 AOÛT 2020',
  holderName = 'NOM ET PRÉNOMS DU LAURÉAT',
  birthDate = '17 Septembre 2000',
  birthPlace = 'Niamey',
  registrationNumber = '20/08/16782',
  issuedDate = '09 JAN. 2026',
  directorTitle = "Le Directeur Général de l'OBEECS",
  directorName = 'Pr ALHOU Bassirou',
  directorSignatureDataUrl,
  ministerTitle = "Le Ministre de l'ES/R/IT",
  ministerName = 'Pr MAMADOU Saïdou',
  ministerSignatureDataUrl,
  verificationCode = 'DOC-XXXX-XXXX',
  compact = false,
}: BacDiplomaPreviewProps) {
  const serieLabel = SERIE_LABELS[serie.toUpperCase()] || serie;

  return (
    <div
      className={`relative w-full aspect-[1.414/1] bg-[#FCFBF2] border-[2px] border-[#8B7132] p-2 sm:p-3.5 shadow-[var(--shadow-elevated)] overflow-hidden select-none ${
        compact ? 'text-[9px]' : 'text-[10px] sm:text-xs md:text-[13px]'
      }`}
    >
      {/* Classical guilloché ornamental perimeter pattern */}
      <div
        aria-hidden="true"
        className="w-full h-full border-[6px] sm:border-[10px] border-transparent relative"
        style={{
          borderImage:
            'repeating-linear-gradient(45deg, #8F7638 0px, #8F7638 3px, #C6B172 3px, #C6B172 6px, #6E6A3A 6px, #6E6A3A 9px, #F4EED5 9px, #F4EED5 12px) 10',
        }}
      >
        <div className="w-full h-full border-[1.5px] border-[#8B7132] bg-[#FEFCF5] relative flex flex-col justify-between px-4 sm:px-8 md:px-12 py-3 sm:py-5">
          {/* Subtle inner hairline */}
          <div className="pointer-events-none absolute inset-[3px] border border-[#C6B172]/60" />

          {/* Subtle watermark Coat of Arms */}
          <img
            src="/assets/aistudio/image_6f3b22af.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[30%] opacity-[0.045] object-contain"
          />

          {/* Top Masthead with dual Coat of Arms */}
          <div className="relative flex items-start justify-between gap-2 sm:gap-4">
            <img
              src="/assets/aistudio/image_6f3b22af.png"
              alt="Armoiries de la République du Niger"
              className="w-11 sm:w-16 md:w-20 h-auto object-contain shrink-0 mt-0.5"
            />

            <div className="text-center space-y-0.5 flex-1 font-serif-display text-[#131815]">
              <p className="font-bold tracking-[0.06em] text-[1.15em]">RÉPUBLIQUE DU NIGER</p>
              <p className="italic text-[0.78em] text-[#39423D]">Fraternité - Travail - Progrès</p>
              <p className="font-bold uppercase text-[0.68em] tracking-[0.03em] pt-0.5 leading-tight">
                MINISTÈRE DE L&apos;ENSEIGNEMENT SUPÉRIEUR, DE LA RECHERCHE ET DE L&apos;INNOVATION TECHNOLOGIQUE
              </p>
              <p className="font-bold uppercase text-[0.78em] leading-tight pt-0.5">
                OFFICE DU BACCALAURÉAT, DES ÉQUIVALENCES ET
                <br />
                DES EXAMENS ET CONCOURS DU SUPÉRIEUR
              </p>
            </div>

            <img
              src="/assets/aistudio/image_6f3b22af.png"
              alt="Armoiries de la République du Niger"
              className="w-11 sm:w-16 md:w-20 h-auto object-contain shrink-0 mt-0.5"
            />
          </div>

          {/* Monumental Title */}
          <div className="relative text-center font-serif-display text-[#111513] py-1 sm:py-2">
            <h2 className="text-[1.95em] sm:text-[2.25em] font-medium tracking-[0.02em] leading-[1.06]">
              DIPLÔME DE BACHELIER
            </h2>
            <p className="text-[1.5em] sm:text-[1.72em] font-normal tracking-[0.015em] leading-[1.12]">
              DE L&apos;ENSEIGNEMENT DU SECOND DEGRÉ
            </p>
          </div>

          {/* Formal Decree & Conferral Body */}
          <div className="relative font-serif-display text-[#131815] space-y-1 sm:space-y-1.5 text-[0.88em] leading-[1.35] px-1 sm:px-3">
            <p className="font-bold">
              Vu le décret n°2020-808/PRN/MESRI du 6 novembre 2020, portant réorganisation du Baccalauréat
            </p>
            <p>
              <strong className="font-bold">Vu</strong>{' '}
              l&apos;Attestation de Réussite au Grade de Bachelier de l&apos;Enseignement du Second Degré
            </p>
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5">
              <p>
                N° <strong className="font-sans font-bold tracking-wide ml-1">{numero}</strong>
              </p>
              <p>
                Série{' '}
                <strong className="font-sans font-bold tracking-wide ml-1">{serieLabel}</strong>
              </p>
            </div>
            <p>
              délivrée par le Président du Jury, le{' '}
              <strong className="font-sans font-bold ml-1">{deliberationDate}</strong>
            </p>
            <p>
              est conféré à{' '}
              <strong className="font-sans font-bold uppercase tracking-wide text-[1.05em] ml-1.5">
                {holderName}
              </strong>
            </p>
            <p>
              né(e) le <strong className="font-sans font-bold ml-1">{birthDate}</strong>
              <span className="mx-3">à</span>
              <strong className="font-sans font-bold">{birthPlace}</strong>
            </p>
            <p>
              le <em className="italic text-[1.04em]">Diplôme de Bachelier de l&apos;Enseignement du Second Degré</em>,
              pour en jouir avec les droits et prérogatives qui y sont attachés.
            </p>
          </div>

          {/* 3-Column Official Signatures */}
          <div className="relative grid grid-cols-3 gap-2 sm:gap-4 items-end pt-2 sm:pt-3 font-serif-display text-center">
            <div className="flex flex-col items-center justify-end h-16 sm:h-20">
              <p className="italic text-[0.72em] text-[#131815] mb-auto">
                Signature de l&apos;Impétrant
              </p>
              <div className="w-3/4 border-b border-dashed border-[#8E8162] mb-2" />
            </div>

            <div className="flex flex-col items-center justify-end h-16 sm:h-20">
              <p className="font-bold text-[0.7em] text-[#131815] leading-tight mb-auto">
                {directorTitle}
              </p>
              {directorSignatureDataUrl ? (
                <img
                  src={directorSignatureDataUrl}
                  alt={`Signature ${directorName}`}
                  className="h-7 sm:h-9 max-w-[110px] object-contain my-0.5"
                />
              ) : (
                <svg viewBox="0 0 120 36" className="w-20 sm:w-24 h-6 sm:h-7 my-0.5" aria-hidden="true">
                  <path
                    d="M12 24 C24 8, 38 30, 52 10 C62 4, 68 28, 86 14 C96 8, 102 20, 110 15"
                    fill="none"
                    stroke="#1D3A8A"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path d="M18 28 L104 24" stroke="#1D3A8A" strokeWidth="1" opacity="0.6" />
                </svg>
              )}
              <p className="font-sans font-bold text-[0.82em] text-[#7A3530] leading-tight">
                {directorName}
              </p>
            </div>

            <div className="flex flex-col items-center justify-end h-16 sm:h-20">
              <p className="font-bold text-[0.7em] text-[#131815] leading-tight mb-auto">
                {ministerTitle}
              </p>
              {ministerSignatureDataUrl ? (
                <img
                  src={ministerSignatureDataUrl}
                  alt={`Signature ${ministerName}`}
                  className="h-7 sm:h-9 max-w-[110px] object-contain my-0.5"
                />
              ) : (
                <svg viewBox="0 0 120 36" className="w-20 sm:w-24 h-6 sm:h-7 my-0.5" aria-hidden="true">
                  <path
                    d="M14 26 C26 4, 42 30, 58 14 C68 6, 74 28, 92 10 C98 4, 106 24, 112 18"
                    fill="none"
                    stroke="#281F5C"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <p className="font-sans font-bold text-[0.82em] text-[#7A3530] leading-tight">
                {ministerName}
              </p>
            </div>
          </div>

          {/* Bottom Disclaimer & Official Registration */}
          <div className="relative flex flex-wrap items-end justify-between gap-2 pt-1.5 font-serif-display text-[0.72em] text-[#131815]">
            <p className="italic">Il ne sera pas délivré de duplicata de ce diplôme.</p>
            <div className="text-right leading-snug">
              <p className="italic">
                Fait à Niamey, le{' '}
                <strong className="font-sans font-bold not-italic text-[#1A3594] tracking-wide ml-1">
                  {issuedDate}
                </strong>
              </p>
              <p className="italic">
                Diplôme enregistré sous le N°{' '}
                <strong className="font-sans font-bold not-italic ml-1">{registrationNumber}</strong>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Micro verification stamp pill bottom center */}
      <div className="absolute bottom-[1px] left-1/2 -translate-x-1/2 bg-[#FCFBF2] px-2 flex items-center gap-1 text-[8px] font-mono text-[#5B533C]">
        <ShieldCheck className="w-2.5 h-2.5 text-[#0E6F40]" />
        <span>ADS GOV360 · Contrôle : {verificationCode}</span>
      </div>
    </div>
  );
}
