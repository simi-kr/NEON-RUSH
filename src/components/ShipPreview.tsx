import type { ShipSkin } from '../game/types';

export function ShipPreview({ skin, size = 56 }: { skin: ShipSkin; size?: number }) {
  const gradId = `ship-grad-${skin.id}`;
  const flameId = `ship-flame-${skin.id}`;
  const glowId = `ship-glow-${skin.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-34 -34 68 68"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="-22" y1="-24" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          {skin.prismatic ? (
            <>
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="50%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#f472b6" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor={skin.hullLight} />
              <stop offset="55%" stopColor={skin.hullDark} />
              <stop offset="100%" stopColor={skin.hullLight} />
            </>
          )}
        </linearGradient>
        <linearGradient id={flameId} x1="0" y1="15" x2="0" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="40%" stopColor={skin.thruster} />
          <stop offset="100%" stopColor={skin.thruster} stopOpacity="0" />
        </linearGradient>
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Twin thruster flames */}
      <polygon points="-12.5,16 -4.5,16 -8.5,30" fill={`url(#${flameId})`} />
      <polygon points="4.5,16 12.5,16 8.5,30" fill={`url(#${flameId})`} />

      {/* Main silhouette matching canvas engine */}
      <path
        d="M0 -25 L7 -6 L23 12 L21 18 L10 14 L8 20 L0 14 L-8 20 L-10 14 L-21 18 L-23 12 L-7 -6 Z"
        fill={`url(#${gradId})`}
        stroke={skin.trim}
        strokeWidth="1.5"
        filter={`url(#${glowId})`}
      />

      {/* Wingtips */}
      <rect x="-22" y="11" width="2.5" height="5" fill="#ffffff" />
      <rect x="19.5" y="11" width="2.5" height="5" fill="#ffffff" />

      {/* Cockpit canopy */}
      <ellipse cx="0" cy="-5" rx="4.2" ry="9" fill="#09091a" stroke={skin.hullLight} strokeWidth="1.2" />
      <ellipse cx="-1.1" cy="-7.6" rx="1.4" ry="3.8" fill="rgba(255,255,255,0.68)" />
    </svg>
  );
}
