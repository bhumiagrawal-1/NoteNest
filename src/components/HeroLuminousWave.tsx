import React from 'react';

export function HeroLuminousWave() {
  return (
    <div
      aria-hidden="true"
      className="relative w-full h-[220px] md:h-[260px] flex items-center justify-center select-none pointer-events-none"
    >
      {/* Flowing luminous wave SVG, tilted glowing folio card & delicate orbital arcs */}
      <svg
        viewBox="0 0 460 260"
        fill="none"
        className="w-full h-full max-w-[460px] overflow-visible"
      >
        <defs>
          <radialGradient id="heroCardAura" cx="54%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#FFD2BC" stopOpacity="0.48" />
            <stop offset="42%" stopColor="#FFB49A" stopOpacity="0.22" />
            <stop offset="72%" stopColor="#9A3B58" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#180A10" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="peachWaveGrad" x1="0" y1="190" x2="460" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D98B78" stopOpacity="0.06" />
            <stop offset="38%" stopColor="#FFB49A" stopOpacity="0.78" />
            <stop offset="74%" stopColor="#FFE3D4" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#D98B78" stopOpacity="0.30" />
          </linearGradient>
          <linearGradient id="roseWaveGrad" x1="0" y1="210" x2="460" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8C324B" stopOpacity="0.05" />
            <stop offset="50%" stopColor="#FFB49A" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#D98B78" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id="glassFolioFill" x1="0" y1="0" x2="90" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE5D6" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#E69A86" stopOpacity="0.40" />
            <stop offset="100%" stopColor="#8F3C50" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="glassFolioStroke" x1="0" y1="0" x2="90" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF0E6" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#FFB49A" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#D98B78" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Soft outer aura */}
        <circle cx="246" cy="126" r="122" fill="url(#heroCardAura)" />

        {/* Orbital arcs */}
        <g className="animate-luminous-orbit" style={{ transformOrigin: '246px 124px' }}>
          <ellipse
            cx="246"
            cy="124"
            rx="154"
            ry="76"
            transform="rotate(-14 246 124)"
            stroke="#FFB49A"
            strokeOpacity="0.28"
            strokeWidth="1"
          />
          <ellipse
            cx="246"
            cy="124"
            rx="116"
            ry="56"
            transform="rotate(18 246 124)"
            stroke="#FFE2D4"
            strokeOpacity="0.22"
            strokeWidth="0.9"
            strokeDasharray="3 6"
          />
          <circle cx="390" cy="94" r="2.4" fill="#FFE2D4" fillOpacity="0.88" />
          <circle cx="104" cy="154" r="2" fill="#FFB49A" fillOpacity="0.72" />
        </g>

        {/* Sweeping luminous wave ribbons */}
        <g className="animate-luminous-wave">
          <path
            d="M-12 204 C 82 130, 152 214, 246 138 C 322 76, 390 128, 468 68"
            stroke="url(#peachWaveGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M0 220 C 96 154, 168 228, 258 156 C 334 94, 400 144, 468 92"
            stroke="url(#roseWaveGrad)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M18 182 C 108 112, 178 192, 260 116 C 328 54, 388 104, 466 48"
            stroke="url(#roseWaveGrad)"
            strokeWidth="1"
            strokeOpacity="0.75"
            strokeLinecap="round"
          />
        </g>

        {/* 4-point star sparkles */}
        <path d="M138 42 L140.5 48.5 L147 51 L140.5 53.5 L138 60 L135.5 53.5 L129 51 L135.5 48.5 Z" fill="#FFE6D6" fillOpacity="0.9" />
        <path d="M402 146 L405 153 L412 156 L405 159 L402 166 L399 159 L392 156 L399 153 Z" fill="#FFE6D6" fillOpacity="0.92" />
        <circle cx="192" cy="196" r="1.8" fill="#FFB49A" fillOpacity="0.7" />
        <circle cx="332" cy="52" r="1.8" fill="#FFE2D4" fillOpacity="0.75" />

        {/* Tilted glowing glass academic folio with graduation cap */}
        <g transform="translate(200, 62) rotate(11 46 54)">
          <rect
            x="0"
            y="0"
            width="92"
            height="108"
            rx="16"
            fill="url(#glassFolioFill)"
            stroke="url(#glassFolioStroke)"
            strokeWidth="1.5"
          />
          <rect
            x="7"
            y="7"
            width="78"
            height="94"
            rx="12"
            stroke="#FFF4EC"
            strokeOpacity="0.22"
            strokeWidth="1"
          />
          {/* Graduation cap silhouette */}
          <path
            d="M23 44 L46 33 L69 44 L46 55 Z"
            fill="#280D16"
            fillOpacity="0.88"
            stroke="#FFF0E6"
            strokeOpacity="0.4"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <path
            d="M32 49 V59 C32 62.5 38.2 65.5 46 65.5 C53.8 65.5 60 62.5 60 59 V49"
            fill="#280D16"
            fillOpacity="0.82"
          />
          <path
            d="M66 46 V60"
            stroke="#280D16"
            strokeOpacity="0.85"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Subtle document note lines */}
          <line x1="22" y1="78" x2="70" y2="78" stroke="#FFF4EC" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
          <line x1="28" y1="86" x2="64" y2="86" stroke="#FFF4EC" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
