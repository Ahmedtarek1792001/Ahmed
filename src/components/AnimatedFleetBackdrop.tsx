import React from 'react';

interface AnimatedFleetBackdropProps {
  className?: string;
}

interface SemiTruckProps {
  cabColor: string;
  cabAccent: string;
  trailerColor: string;
  stripeColor: string;
  direction?: 'ltr' | 'rtl';
  className?: string;
}

const Wheel: React.FC<{ cx: number; cy: number; r?: number; spinClass: string }> = ({
  cx,
  cy,
  r = 10,
  spinClass,
}) => (
  <g transform={`translate(${cx}, ${cy})`}>
    <circle r={r} fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
    <circle r={r * 0.56} fill="#94A3B8" />
    <g className={spinClass}>
      <line x1={-r * 0.45} y1="0" x2={r * 0.45} y2="0" stroke="#1E293B" strokeWidth="1.4" />
      <line x1="0" y1={-r * 0.45} x2="0" y2={r * 0.45} stroke="#1E293B" strokeWidth="1.4" />
    </g>
    <circle r={r * 0.22} fill="#0F172A" />
  </g>
);

const SemiTruckSvg: React.FC<SemiTruckProps> = ({
  cabColor,
  cabAccent,
  trailerColor,
  stripeColor,
  direction = 'ltr',
  className = 'w-[250px] sm:w-[320px] h-auto',
}) => {
  const spinClass = direction === 'ltr' ? 'fleet-wheel-cw' : 'fleet-wheel-ccw';
  return (
    <svg
      viewBox="0 0 360 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} ${direction === 'rtl' ? '-scale-x-100' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`beam-${cabColor.replace('#', '')}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse cx="164" cy="100" rx="146" ry="7" fill="#020617" opacity="0.65" />

      <polygon
        points="296,74 359,62 359,98 296,86"
        fill={`url(#beam-${cabColor.replace('#', '')})`}
      />

      <rect x="14" y="16" width="194" height="64" rx="4" fill={trailerColor} />
      <rect x="14" y="16" width="194" height="7" rx="3" fill="#FFFFFF" opacity="0.35" />
      <rect x="14" y="47" width="194" height="6" fill={stripeColor} opacity="0.92" />
      <g stroke="#94A3B8" strokeWidth="1" opacity="0.4">
        <line x1="42" y1="20" x2="42" y2="76" />
        <line x1="70" y1="20" x2="70" y2="76" />
        <line x1="98" y1="20" x2="98" y2="76" />
        <line x1="126" y1="20" x2="126" y2="76" />
        <line x1="154" y1="20" x2="154" y2="76" />
        <line x1="182" y1="20" x2="182" y2="76" />
      </g>
      <rect x="196" y="21" width="10" height="22" rx="2" fill="#CBD5E1" />
      <rect x="64" y="80" width="96" height="9" rx="2" fill="#1E293B" />
      <rect x="16" y="80" width="190" height="4" fill="#334155" />
      <rect x="14" y="68" width="4" height="8" rx="1" fill="#EF4444" />
      <circle cx="24" cy="77" r="1.8" fill="#F59E0B" />
      <circle cx="110" cy="77" r="1.8" fill="#F59E0B" />
      <circle cx="198" cy="77" r="1.8" fill="#F59E0B" />

      <rect x="206" y="75" width="16" height="6" fill="#0F172A" />
      <rect x="218" y="20" width="4" height="48" rx="1.5" fill="#94A3B8" />

      <path
        d="M214 34C214 29 218 25 223 25H254C260 25 266 29 270 36L278 49H292C296 49 299 52 299 56V84H214V34Z"
        fill={cabColor}
      />
      <path
        d="M222 25H253C258 25 263 28 267 34L272 44H222V25Z"
        fill={cabAccent}
        opacity="0.85"
      />
      <path d="M254 36H268L276 49H254V36Z" fill="#BAE6FD" />
      <rect x="234" y="36" width="16" height="13" rx="2" fill="#7DD3FC" opacity="0.85" />
      <rect x="292" y="57" width="6" height="17" rx="1.5" fill="#E2E8F0" />
      <rect x="235" y="74" width="28" height="11" rx="4" fill="#94A3B8" />
      <rect x="289" y="80" width="12" height="7" rx="2" fill="#CBD5E1" />
      <rect x="294" y="74" width="5" height="5" rx="1.5" fill="#FEF08A" />

      <Wheel cx={42} cy={89} r={9.5} spinClass={spinClass} />
      <Wheel cx={64} cy={89} r={9.5} spinClass={spinClass} />
      <Wheel cx={222} cy={89} r={10} spinClass={spinClass} />
      <Wheel cx={245} cy={89} r={10} spinClass={spinClass} />
      <Wheel cx={280} cy={89} r={10} spinClass={spinClass} />
    </svg>
  );
};

const CargoBoxTruckSvg: React.FC<{
  cabColor: string;
  boxColor: string;
  accentColor: string;
  direction?: 'ltr' | 'rtl';
  className?: string;
}> = ({
  cabColor,
  boxColor,
  accentColor,
  direction = 'ltr',
  className = 'w-[175px] sm:w-[225px] h-auto',
}) => {
  const spinClass = direction === 'ltr' ? 'fleet-wheel-cw' : 'fleet-wheel-ccw';
  return (
    <svg
      viewBox="0 0 240 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} ${direction === 'rtl' ? '-scale-x-100' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`box-beam-${cabColor.replace('#', '')}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse cx="114" cy="90" rx="98" ry="6" fill="#020617" opacity="0.6" />
      <polygon
        points="204,67 240,57 240,86 204,76"
        fill={`url(#box-beam-${cabColor.replace('#', '')})`}
      />

      <rect x="14" y="18" width="132" height="54" rx="4" fill={boxColor} />
      <rect x="14" y="42" width="132" height="6" fill={accentColor} />
      <rect x="14" y="72" width="134" height="5" fill="#334155" />
      <rect x="14" y="61" width="4" height="7" rx="1" fill="#EF4444" />

      <path
        d="M148 34C148 30 151 27 155 27H179C186 27 193 33 197 43L204 54V77H148V34Z"
        fill={cabColor}
      />
      <path d="M167 34H182L192 49H167V34Z" fill="#BAE6FD" />
      <rect x="198" y="65" width="5" height="5" rx="1.5" fill="#FEF08A" />
      <rect x="194" y="72" width="11" height="6" rx="2" fill="#CBD5E1" />

      <Wheel cx={48} cy={80} r={9.5} spinClass={spinClass} />
      <Wheel cx={176} cy={80} r={9.5} spinClass={spinClass} />
    </svg>
  );
};

export const AnimatedFleetBackdrop: React.FC<AnimatedFleetBackdropProps> = ({
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden bg-[#0F2442] ${className}`}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#0A1931] via-[#173B6B] to-[#2B588C]" />
      <div className="absolute inset-x-0 bottom-[34%] h-40 bg-gradient-to-t from-amber-500/25 via-sky-400/15 to-transparent" />

      <svg
        viewBox="0 0 1440 340"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-[36%] h-[28%] w-full opacity-80"
      >
        <path
          d="M0 340 V250 H110 V220 H220 V250 H300 V270 H420 V210 H590 V270 H760 V240 H910 V270 H1020 V200 H1210 V270 H1340 V235 H1440 V340 Z"
          fill="#0F2038"
        />
        <g fill="#FBBF24" opacity="0.45">
          <rect x="445" y="232" width="18" height="10" rx="1" />
          <rect x="475" y="232" width="18" height="10" rx="1" />
          <rect x="505" y="232" width="18" height="10" rx="1" />
          <rect x="1045" y="226" width="20" height="10" rx="1" />
          <rect x="1080" y="226" width="20" height="10" rx="1" />
          <rect x="1115" y="226" width="20" height="10" rx="1" />
        </g>
        <g stroke="#1E3A5F" strokeWidth="3">
          <line x1="250" y1="250" x2="250" y2="145" />
          <line x1="250" y1="155" x2="325" y2="132" />
          <line x1="820" y1="260" x2="820" y2="160" />
          <line x1="820" y1="170" x2="890" y2="148" />
        </g>
      </svg>

      <div className="absolute inset-x-0 bottom-0 h-[38%] min-h-[230px] max-h-[380px] border-t-2 border-slate-500/40 bg-gradient-to-b from-[#1E293B] via-[#131C2E] to-[#0B1120]">
        <div className="absolute inset-x-0 top-0 flex justify-around opacity-55">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="relative flex flex-col items-center">
              <div className="h-8 w-0.5 bg-slate-500/60" />
              <div className="h-1.5 w-4 rounded-full bg-amber-300 shadow-[0_0_24px_8px_rgba(252,211,77,0.35)]" />
            </div>
          ))}
        </div>

        <div
          className="absolute inset-x-0 top-[31%] h-[2px] opacity-40"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, #E2E8F0 0 38px, transparent 38px 82px)',
          }}
        />

        <div className="absolute inset-x-0 top-[53%] h-2 border-y border-slate-500/50 bg-slate-700/70" />

        <div
          className="absolute inset-x-0 top-[76%] h-[2.5px] opacity-55"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, #FCD34D 0 46px, transparent 46px 96px)',
          }}
        />

        <div
          className="fleet-drive-rtl absolute bottom-[67%] left-0 will-change-transform"
          style={{ animationDuration: '28s', animationDelay: '-7s' }}
        >
          <CargoBoxTruckSvg
            cabColor="#E2E8F0"
            boxColor="#CBD5E1"
            accentColor="#2563EB"
            direction="rtl"
            className="w-[155px] sm:w-[190px] h-auto opacity-90"
          />
        </div>

        <div
          className="fleet-drive-rtl absolute bottom-[67%] left-0 will-change-transform"
          style={{ animationDuration: '28s', animationDelay: '-21s' }}
        >
          <SemiTruckSvg
            cabColor="#1D4ED8"
            cabAccent="#1E40AF"
            trailerColor="#F1F5F9"
            stripeColor="#0284C7"
            direction="rtl"
            className="w-[210px] sm:w-[260px] h-auto opacity-90"
          />
        </div>

        <div
          className="fleet-drive-rtl absolute bottom-[47%] left-0 will-change-transform"
          style={{ animationDuration: '22s', animationDelay: '-3s' }}
        >
          <SemiTruckSvg
            cabColor="#DC2626"
            cabAccent="#991B1B"
            trailerColor="#E2E8F0"
            stripeColor="#DC2626"
            direction="rtl"
            className="w-[230px] sm:w-[290px] h-auto"
          />
        </div>

        <div
          className="fleet-drive-rtl absolute bottom-[47%] left-0 will-change-transform"
          style={{ animationDuration: '22s', animationDelay: '-14s' }}
        >
          <CargoBoxTruckSvg
            cabColor="#0F766E"
            boxColor="#F8FAFC"
            accentColor="#0D9488"
            direction="rtl"
            className="w-[175px] sm:w-[215px] h-auto"
          />
        </div>

        <div
          className="fleet-drive-ltr absolute bottom-[24%] left-0 will-change-transform"
          style={{ animationDuration: '20s', animationDelay: '-5s' }}
        >
          <SemiTruckSvg
            cabColor="#2563EB"
            cabAccent="#1D4ED8"
            trailerColor="#F8FAFC"
            stripeColor="#2563EB"
            direction="ltr"
            className="w-[245px] sm:w-[310px] h-auto"
          />
        </div>

        <div
          className="fleet-drive-ltr absolute bottom-[24%] left-0 will-change-transform"
          style={{ animationDuration: '20s', animationDelay: '-15s' }}
        >
          <CargoBoxTruckSvg
            cabColor="#D97706"
            boxColor="#F1F5F9"
            accentColor="#F59E0B"
            direction="ltr"
            className="w-[185px] sm:w-[225px] h-auto"
          />
        </div>

        <div
          className="fleet-drive-ltr absolute bottom-[4%] left-0 will-change-transform"
          style={{ animationDuration: '16s', animationDelay: '-2s' }}
        >
          <SemiTruckSvg
            cabColor="#0F172A"
            cabAccent="#334155"
            trailerColor="#F8FAFC"
            stripeColor="#F59E0B"
            direction="ltr"
            className="w-[270px] sm:w-[350px] h-auto"
          />
        </div>

        <div
          className="fleet-drive-ltr absolute bottom-[4%] left-0 will-change-transform"
          style={{ animationDuration: '16s', animationDelay: '-10s' }}
        >
          <SemiTruckSvg
            cabColor="#0284C7"
            cabAccent="#0369A1"
            trailerColor="#E2E8F0"
            stripeColor="#0EA5E9"
            direction="ltr"
            className="w-[260px] sm:w-[335px] h-auto"
          />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-transparent to-slate-950/35"
      />
    </div>
  );
};
