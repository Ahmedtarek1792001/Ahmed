import React from 'react';

interface LoginHudVisualProps {
  brandTitle: string;
  compact?: boolean;
}

export const LoginHudVisual: React.FC<LoginHudVisualProps> = ({
  brandTitle,
  compact = false,
}) => {
  const tickAngles = Array.from({ length: 72 }, (_, i) => i * 5);
  const waveHeights = [
    10, 18, 12, 26, 16, 34, 22, 42, 28, 18, 38, 48, 26, 16, 32, 44, 20, 14, 30,
    22, 12, 24, 16, 10,
  ];
  const powerBlocks = Array.from({ length: 9 }, (_, i) => i);
  const ladderValues = [740, 720, 700, 680, 640, 620, 600, 580, 560, 540];

  return (
    <div
      aria-hidden="true"
      className={`relative flex w-full items-center justify-center overflow-hidden bg-black select-none ${
        compact ? 'h-56 px-4 py-3' : 'h-full min-h-[540px] p-6 xl:p-10'
      }`}
    >
      {/* Subtle cyan ambient backlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 46% 50%, rgba(0, 216, 255, 0.16) 0%, rgba(0, 140, 185, 0.06) 38%, rgba(0, 0, 0, 0) 70%)',
        }}
      />

      <svg
        viewBox="0 0 960 620"
        className="relative z-10 h-full w-full max-h-[680px] max-w-[960px]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id="hud-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter
            id="hud-soft-glow"
            x="-35%"
            y="-35%"
            width="170%"
            height="170%"
          >
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="core-radial" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.22" />
            <stop offset="68%" stopColor="#00a8cc" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Top-left Operator / Driver Radar Circle & Circuit Traces */}
        <g transform="translate(135, 118)" filter="url(#hud-glow)">
          <circle
            cx="0"
            cy="0"
            r="52"
            stroke="#00d8ff"
            strokeWidth="1.5"
            strokeOpacity="0.85"
          />
          <circle
            cx="0"
            cy="0"
            r="43"
            stroke="#00d8ff"
            strokeWidth="1.2"
            strokeDasharray="18 8 6 8"
            strokeOpacity="0.7"
          />
          <circle cx="0" cy="0" r="32" fill="#00d8ff" fillOpacity="0.14" />
          {/* Silhouette inside top-left circle */}
          <circle cx="0" cy="-14" r="7" fill="#00e5ff" fillOpacity="0.85" />
          <path
            d="M-12 18 L-9 -3 C-9 -6 -5 -7 0 -7 C5 -7 9 -6 9 -3 L12 18 L6 18 L4 4 L4 24 L-4 24 L-4 4 L-6 18 Z"
            fill="#00e5ff"
            fillOpacity="0.85"
          />
        </g>

        {/* Top-left connector traces into main dial */}
        <g stroke="#00d8ff" strokeWidth="1.5" strokeOpacity="0.75">
          <path d="M187 118 L245 118 L295 162" />
          <polygon points="225,112 234,118 225,124" fill="#00d8ff" />
          <polygon points="244,112 253,118 244,124" fill="#00d8ff" />

          {/* Lower-left node traces */}
          <circle cx="88" cy="212" r="9" fill="#00d8ff" fillOpacity="0.35" />
          <circle cx="88" cy="212" r="4" fill="#00e5ff" />
          <path d="M97 212 L152 212 L212 268" />

          <circle cx="72" cy="285" r="8" fill="#00d8ff" fillOpacity="0.3" />
          <circle cx="72" cy="285" r="3.5" fill="#00e5ff" />
          <path d="M80 285 L138 285 L196 315" />
        </g>

        {/* Top-right circuit nodes + signal tag */}
        <g stroke="#00d8ff" strokeWidth="1.5" strokeOpacity="0.8">
          <path d="M510 105 L568 78 L732 78" />
          <circle cx="620" cy="78" r="14" strokeOpacity="0.7" />
          <circle cx="620" cy="78" r="5" fill="#00e5ff" />
          <circle cx="662" cy="78" r="14" strokeOpacity="0.7" />
          <circle cx="662" cy="78" r="5" fill="#00e5ff" />
          <circle cx="704" cy="78" r="14" strokeOpacity="0.7" />
          <circle cx="704" cy="78" r="5" fill="#00e5ff" />

          <polygon
            points="755,58 848,58 836,86 767,86"
            fill="#00d8ff"
            fillOpacity="0.18"
            stroke="#00e5ff"
            strokeWidth="1.5"
          />
          <text
            x="802"
            y="76"
            textAnchor="middle"
            fill="#7ceeff"
            fontSize="9"
            fontFamily="monospace"
            fontWeight="700"
            letterSpacing="1.2"
          >
            FLEET LINK
          </text>

          <circle cx="808" cy="155" r="9" fill="#00d8ff" fillOpacity="0.3" />
          <circle cx="808" cy="155" r="4" fill="#00e5ff" />
          <path d="M799 155 L745 155 L702 198" />

          <circle cx="822" cy="222" r="8" fill="#00d8ff" fillOpacity="0.3" />
          <circle cx="822" cy="222" r="3.5" fill="#00e5ff" />
          <path d="M814 222 L762 222 L725 256" />
        </g>

        {/* Central Concentric HUD Dial */}
        <g transform="translate(430, 310)">
          <circle cx="0" cy="0" r="198" fill="url(#core-radial)" />

          {/* Outer segmented arc ring */}
          <circle
            cx="0"
            cy="0"
            r="204"
            stroke="#00d8ff"
            strokeWidth="2.5"
            strokeDasharray="165 28 75 24 210 34"
            strokeOpacity="0.85"
            filter="url(#hud-glow)"
          />
          <circle
            cx="0"
            cy="0"
            r="192"
            stroke="#00d8ff"
            strokeWidth="1.2"
            strokeOpacity="0.55"
          />

          {/* Radial degree ticks */}
          <g stroke="#00e5ff" strokeOpacity="0.85">
            {tickAngles.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const inner = idx % 6 === 0 ? 168 : idx % 2 === 0 ? 174 : 179;
              const outer = 188;
              return (
                <line
                  key={deg}
                  x1={Math.cos(rad) * inner}
                  y1={Math.sin(rad) * inner}
                  x2={Math.cos(rad) * outer}
                  y2={Math.sin(rad) * outer}
                  strokeWidth={idx % 6 === 0 ? 2 : 1.1}
                />
              );
            })}
          </g>

          {/* Animated inner calibration ring */}
          <g className="origin-center animate-[spin_48s_linear_infinite] motion-reduce:animate-none">
            <circle
              cx="0"
              cy="0"
              r="156"
              stroke="#00e5ff"
              strokeWidth="2"
              strokeDasharray="36 14 12 14"
              strokeOpacity="0.75"
            />
            <circle
              cx="0"
              cy="0"
              r="138"
              stroke="#00d8ff"
              strokeWidth="1.2"
              strokeDasharray="4 10"
              strokeOpacity="0.65"
            />
          </g>

          {/* Inner clean containment ring */}
          <circle
            cx="0"
            cy="0"
            r="124"
            stroke="#00e5ff"
            strokeWidth="2.2"
            strokeOpacity="0.95"
            filter="url(#hud-glow)"
          />

          {/* 3D Cyan Wireframe Head Bust (matching centerpiece in screenshot) */}
          <g
            stroke="#16ebff"
            strokeWidth="1.2"
            strokeOpacity="0.9"
            filter="url(#hud-glow)"
          >
            {/* Outer head & neck silhouette */}
            <path
              d="M-36 -38 C-40 -68 -20 -86 0 -86 C22 -86 42 -68 38 -36 C44 -28 45 -16 39 -6 C36 2 35 16 24 28 C16 37 14 44 16 58 L38 74 L-38 74 L-18 58 C-16 44 -18 37 -26 28 C-37 16 -38 2 -41 -6 C-45 -16 -44 -28 -36 -38 Z"
              fill="#00e5ff"
              fillOpacity="0.06"
              strokeWidth="1.6"
            />

            {/* Vertical cranial & facial meridians */}
            <path d="M0 -86 L0 74" strokeOpacity="0.75" />
            <path d="M-16 -83 C-20 -45 -22 0 -13 42 L-18 74" />
            <path d="M16 -83 C20 -45 22 0 13 42 L18 74" />
            <path d="M-29 -68 C-34 -32 -32 8 -21 40 L-29 74" />
            <path d="M29 -68 C34 -32 32 8 21 40 L29 74" />

            {/* Horizontal latitude mesh rings across cranium & face */}
            <path d="M-27 -70 Q0 -62 27 -70" />
            <path d="M-36 -52 Q0 -42 36 -52" />
            <path d="M-39 -33 Q0 -23 39 -33" />
            <path d="M-40 -14 Q0 -4 40 -14" />
            <path d="M-36 4 Q0 14 36 4" />
            <path d="M-27 21 Q0 31 27 21" />
            <path d="M-18 38 Q0 45 18 38" />
            <path d="M-18 55 Q0 61 18 55" />

            {/* Eye sockets, brow ridge, nose bridge & jaw mesh */}
            <path
              d="M-24 -22 L-10 -18 L-6 -24 L-20 -27 Z"
              fill="#00e5ff"
              fillOpacity="0.18"
            />
            <path
              d="M24 -22 L10 -18 L6 -24 L20 -27 Z"
              fill="#00e5ff"
              fillOpacity="0.18"
            />
            <path d="M-4 -20 L0 4 L5 -20" strokeOpacity="0.95" />
            <path d="M-13 15 Q0 19 13 15" strokeOpacity="0.9" />
            <path d="M-9 23 Q0 26 9 23" strokeOpacity="0.75" />
          </g>
        </g>

        {/* Right Curved HUD Arc & Segmented Energy Gauge */}
        <g transform="translate(430, 310)" filter="url(#hud-glow)">
          {/* Thick outer curved cyan arc */}
          <path
            d="M 140 -195 A 240 240 0 0 1 205 125"
            stroke="#00d8ff"
            strokeWidth="12"
            strokeLinecap="butt"
            strokeOpacity="0.88"
            fill="none"
          />
          <path
            d="M 132 -208 A 248 248 0 0 1 215 132"
            stroke="#00e5ff"
            strokeWidth="2"
            strokeOpacity="0.65"
            fill="none"
          />

          {/* Curved segmented blocks */}
          {powerBlocks.map((idx) => {
            const angle = (-38 + idx * 11) * (Math.PI / 180);
            const r1 = 266;
            const r2 = 294;
            const dAngle = 0.13;
            const x1 = Math.cos(angle) * r1;
            const y1 = Math.sin(angle) * r1;
            const x2 = Math.cos(angle) * r2;
            const y2 = Math.sin(angle) * r2;
            const x3 = Math.cos(angle + dAngle) * r2;
            const y3 = Math.sin(angle + dAngle) * r2;
            const x4 = Math.cos(angle + dAngle) * r1;
            const y4 = Math.sin(angle + dAngle) * r1;
            const op = idx < 6 ? 0.88 : 0.35;
            return (
              <polygon
                key={idx}
                points={`${x1},${y1} ${x2},${y2} ${x3},${y3} ${x4},${y4}`}
                fill="#00d8ff"
                fillOpacity={op}
              />
            );
          })}
        </g>

        {/* Right-bottom stepped numeric ladder (740 .. 540) */}
        <g
          fontFamily="monospace"
          fontWeight="800"
          fontSize="24"
          fontStyle="italic"
          letterSpacing="3"
        >
          {ladderValues.map((val, idx) => (
            <text
              key={val}
              x={745 - idx * 7}
              y={370 + idx * 20}
              fill="#00d8ff"
              fillOpacity={0.18 + (ladderValues.length - idx) * 0.045}
            >
              {val}
            </text>
          ))}
        </g>

        {/* Bottom-left Frequency Filter Bar & Waveform */}
        <g transform="translate(36, 365)">
          <text
            x="6"
            y="-8"
            fill="#7ceeff"
            fillOpacity="0.85"
            fontSize="11"
            fontFamily="monospace"
            fontWeight="700"
            letterSpacing="1.5"
          >
            SIGNAL SYNC
          </text>
          <rect
            x="0"
            y="0"
            width="162"
            height="14"
            rx="7"
            stroke="#00d8ff"
            strokeWidth="1.3"
            strokeOpacity="0.8"
          />
          {Array.from({ length: 14 }, (_, i) => (
            <rect
              key={i}
              x={7 + i * 10.5}
              y="3.5"
              width="7"
              height="7"
              rx="1.5"
              fill="#00d8ff"
              fillOpacity={i < 10 ? 0.85 : 0.25}
            />
          ))}

          {/* Symmetric cyan waveform */}
          <g transform="translate(0, 62)" filter="url(#hud-glow)">
            <line
              x1="0"
              y1="0"
              x2="232"
              y2="0"
              stroke="#00d8ff"
              strokeWidth="1"
              strokeOpacity="0.45"
            />
            {waveHeights.map((h, i) => (
              <rect
                key={i}
                x={i * 9.5}
                y={-h / 2}
                width="4"
                height={h}
                rx="1.5"
                fill="#00e5ff"
                fillOpacity="0.82"
              />
            ))}
          </g>
        </g>

        {/* Bottom 3 Target Circles */}
        <g transform="translate(275, 538)" stroke="#00d8ff" strokeOpacity="0.75">
          {[0, 68, 136].map((cx) => (
            <g key={cx} transform={`translate(${cx}, 0)`}>
              <circle cx="0" cy="0" r="27" strokeWidth="1.3" />
              <circle
                cx="0"
                cy="0"
                r="19"
                strokeWidth="1"
                strokeDasharray="5 4"
              />
              <line x1="-24" y1="0" x2="24" y2="0" strokeWidth="0.9" />
              <line x1="0" y1="-24" x2="0" y2="24" strokeWidth="0.9" />
            </g>
          ))}
          <line x1="-28" y1="30" x2="180" y2="30" strokeWidth="1.2" />
        </g>

        {/* Bottom-right Cyan System Plate & Code 07 */}
        <g transform="translate(500, 560)" filter="url(#hud-glow)">
          <polygon
            points="0,0 245,0 232,20 -13,20"
            fill="#00c8f0"
            fillOpacity="0.92"
          />
          <text
            x="116"
            y="14"
            textAnchor="middle"
            fill="#02131c"
            fontSize="10.5"
            fontWeight="800"
            fontFamily="sans-serif"
            letterSpacing="0.6"
          >
            {brandTitle.slice(0, 28)}
          </text>

          <polygon
            points="270,0 365,0 356,20 261,20"
            stroke="#00d8ff"
            strokeWidth="1.6"
            fill="#00d8ff"
            fillOpacity="0.12"
          />
          <text
            x="313"
            y="15"
            textAnchor="middle"
            fill="#00e5ff"
            fontSize="14"
            fontFamily="monospace"
            fontWeight="800"
            letterSpacing="4"
          >
            07
          </text>
        </g>
      </svg>
    </div>
  );
};
