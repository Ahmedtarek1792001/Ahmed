import React, { useId } from 'react';

interface LogisticsRouteBackdropProps {
  className?: string;
}

export const LogisticsRouteBackdrop: React.FC<LogisticsRouteBackdropProps> = ({
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gridPatternId = `logistics-grid-${uid}`;
  const topGlowId = `logistics-top-${uid}`;
  const bottomGlowId = `logistics-bottom-${uid}`;
  const vignetteId = `logistics-vignette-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden bg-[#030712] ${className}`}
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <pattern
            id={gridPatternId}
            width="56"
            height="56"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 56 0 L 0 0 0 56"
              fill="none"
              stroke="#1E293B"
              strokeWidth="0.9"
            />
          </pattern>

          <radialGradient id={topGlowId} cx="50%" cy="18%" r="52%">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#0F172A" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#030712" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={bottomGlowId} cx="76%" cy="80%" r="45%">
            <stop offset="0%" stopColor="#0284C7" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#030712" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={vignetteId} cx="50%" cy="50%" r="72%">
            <stop offset="40%" stopColor="#030712" stopOpacity="0" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.65" />
          </radialGradient>
        </defs>

        {/* Deep Architectural Canvas */}
        <rect width="1440" height="900" fill="#030712" />
        <rect
          width="1440"
          height="900"
          fill={`url(#${gridPatternId})`}
          opacity="0.45"
        />
        <rect width="1440" height="900" fill={`url(#${topGlowId})`} />
        <rect width="1440" height="900" fill={`url(#${bottomGlowId})`} />

        {/* Static Freight Corridor Tracks */}
        <g fill="none" stroke="#1E293B" strokeWidth="1.5" opacity="0.9">
          <path d="M -90 640 C 200 580, 410 340, 720 365 C 1020 390, 1190 215, 1530 255" />
          <path d="M -80 230 C 210 285, 430 560, 750 535 C 1040 512, 1230 645, 1530 585" />
          <path d="M 110 930 C 310 735, 520 570, 780 435 C 1015 312, 1185 135, 1370 -40" />
          <path d="M -50 445 C 260 415, 510 215, 860 228 C 1150 238, 1295 385, 1510 365" />
          <path d="M 410 -40 C 485 210, 625 450, 825 660 C 950 790, 1085 865, 1210 940" />
        </g>

        {/* Smooth Animated Freight Signal Pulses */}
        <g fill="none" strokeLinecap="round">
          <path
            d="M -90 640 C 200 580, 410 340, 720 365 C 1020 390, 1190 215, 1530 255"
            stroke="#3B82F6"
            strokeWidth="2.5"
            strokeDasharray="96 264"
            className="logistics-route-flow"
            opacity="0.9"
          />
          <path
            d="M -80 230 C 210 285, 430 560, 750 535 C 1040 512, 1230 645, 1530 585"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeDasharray="74 286"
            className="logistics-route-flow-slow"
            opacity="0.75"
          />
          <path
            d="M 110 930 C 310 735, 520 570, 780 435 C 1015 312, 1185 135, 1370 -40"
            stroke="#F59E0B"
            strokeWidth="1.8"
            strokeDasharray="58 302"
            className="logistics-route-flow-accent"
            opacity="0.7"
          />
          <path
            d="M -50 445 C 260 415, 510 215, 860 228 C 1150 238, 1295 385, 1510 365"
            stroke="#60A5FA"
            strokeWidth="1.6"
            strokeDasharray="64 296"
            className="logistics-route-flow-slow"
            opacity="0.6"
          />
          <path
            d="M 410 -40 C 485 210, 625 450, 825 660 C 950 790, 1085 865, 1210 940"
            stroke="#3B82F6"
            strokeWidth="1.6"
            strokeDasharray="50 310"
            className="logistics-route-flow"
            opacity="0.55"
          />
        </g>

        {/* Architectural Corridor Waypoints */}
        <g>
          <circle cx="290" cy="485" r="9" fill="#030712" stroke="#3B82F6" strokeWidth="1.6" opacity="0.85" />
          <circle cx="290" cy="485" r="2.8" fill="#60A5FA" />

          <circle cx="520" cy="295" r="8" fill="#030712" stroke="#38BDF8" strokeWidth="1.5" opacity="0.8" />
          <circle cx="520" cy="295" r="2.5" fill="#BAE6FD" />

          <circle cx="945" cy="340" r="9" fill="#030712" stroke="#F59E0B" strokeWidth="1.6" opacity="0.85" />
          <circle cx="945" cy="340" r="2.8" fill="#FCD34D" />

          <circle cx="1145" cy="260" r="8" fill="#030712" stroke="#38BDF8" strokeWidth="1.5" opacity="0.8" />
          <circle cx="1145" cy="260" r="2.5" fill="#7DD3FC" />

          <circle cx="1195" cy="575" r="8" fill="#030712" stroke="#3B82F6" strokeWidth="1.5" opacity="0.75" />
          <circle cx="1195" cy="575" r="2.5" fill="#60A5FA" />
        </g>

        <rect width="1440" height="900" fill={`url(#${vignetteId})`} />
      </svg>
    </div>
  );
};
