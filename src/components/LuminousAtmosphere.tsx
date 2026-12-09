import React, { memo } from 'react';

interface LuminousAtmosphereProps {
  variant?: 'workspace' | 'auth';
}

export const LuminousAtmosphere = memo(function LuminousAtmosphere({
  variant = 'workspace',
}: LuminousAtmosphereProps) {
  const positionClass =
    variant === 'workspace'
      ? 'fixed inset-0 md:left-[264px] -z-10'
      : 'absolute inset-0 -z-10';

  return (
    <div
      aria-hidden="true"
      className={`${positionClass} pointer-events-none overflow-hidden select-none`}
      style={{
        contain: 'strict',
        transform: 'translateZ(0)',
        background:
          'linear-gradient(180deg, #110509 0%, #1C0810 24%, #2F101B 42%, #6E333E 58%, #C47F74 72%, #EAD0C3 86%, #F6EAE0 100%)',
      }}
    >
      {/* Upper-right soft peach, rose-gold & subtle twilight violet luminous bloom */}
      <div
        className="absolute -top-[16%] -right-[8%] w-[78vw] max-w-[1040px] h-[68vh] max-h-[760px] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 58% 48%, rgba(255, 178, 146, 0.34) 0%, rgba(217, 120, 108, 0.20) 36%, rgba(138, 62, 168, 0.14) 58%, rgba(24, 10, 16, 0) 78%)',
        }}
      />

      {/* Mid-right horizon peach-rose atmospheric spill */}
      <div
        className="absolute top-[22%] right-[-6%] w-[64vw] max-w-[820px] h-[48vh] max-h-[540px] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 55% 50%, rgba(255, 186, 156, 0.30) 0%, rgba(217, 139, 120, 0.16) 44%, rgba(124, 52, 84, 0.08) 66%, rgba(24, 10, 16, 0) 82%)',
        }}
      />

      {/* Subtle violet-crimson atmospheric nebula on mid-left / center */}
      <div
        className="absolute top-[12%] left-[8%] w-[52vw] max-w-[680px] h-[44vh] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(120, 44, 106, 0.16) 0%, rgba(81, 29, 43, 0.12) 48%, rgba(17, 5, 9, 0) 76%)',
        }}
      />

      {/* Lower warm peach-ivory atmospheric glow behind reading panels */}
      <div
        className="absolute -bottom-[14%] left-[4%] w-[86vw] max-w-[1120px] h-[50vh] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 50% 60%, rgba(255, 224, 206, 0.52) 0%, rgba(245, 212, 194, 0.25) 52%, rgba(246, 234, 224, 0) 80%)',
        }}
      />

      {/* Delicate stationary sweeping wave ribbons across the dark-to-warm horizon */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        fill="none"
        className="absolute inset-0 w-full h-full opacity-75"
      >
        <defs>
          <linearGradient id="noirWavePeach" x1="160" y1="320" x2="1440" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D98B78" stopOpacity="0.02" />
            <stop offset="38%" stopColor="#FFB49A" stopOpacity="0.32" />
            <stop offset="72%" stopColor="#FFD2BC" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#D98B78" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="noirWaveViolet" x1="0" y1="480" x2="1440" y2="260" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9C54A8" stopOpacity="0.04" />
            <stop offset="45%" stopColor="#D98B78" stopOpacity="0.24" />
            <stop offset="80%" stopColor="#FFB49A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#E6B8A8" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        <path
          d="M-40 370 C 320 260, 680 390, 1080 230 C 1260 158, 1380 178, 1500 130"
          stroke="url(#noirWavePeach)"
          strokeWidth="1.35"
        />
        <path
          d="M-40 405 C 360 300, 720 420, 1110 270 C 1270 208, 1390 220, 1500 175"
          stroke="url(#noirWavePeach)"
          strokeWidth="0.9"
          strokeOpacity="0.65"
        />
        <path
          d="M-60 510 C 310 410, 740 535, 1150 385 C 1310 326, 1415 340, 1510 300"
          stroke="url(#noirWaveViolet)"
          strokeWidth="1.2"
          strokeOpacity="0.7"
        />
      </svg>
    </div>
  );
});
