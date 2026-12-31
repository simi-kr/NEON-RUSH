export function TitleLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`select-none ${className}`} role="img" aria-label="NEON RUSH">
      <svg
        viewBox="0 0 640 164"
        className="w-full h-auto overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="nr-neon-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="48%" stopColor="#a78bfa" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>
          <linearGradient id="nr-rush-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fdf2f8" />
            <stop offset="50%" stopColor="#67e8f9" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
          <linearGradient id="nr-bar-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(34,211,238,0)" />
            <stop offset="28%" stopColor="#22d3ee" />
            <stop offset="72%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="rgba(236,72,153,0)" />
          </linearGradient>
          <filter id="nr-glow" x="-18%" y="-25%" width="136%" height="150%">
            <feGaussianBlur stdDeviation="5.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="nr-soft-glow" x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="9" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ambient horizontal speed streaks behind wordmark */}
        <line x1="64" y1="30" x2="210" y2="30" stroke="url(#nr-bar-grad)" strokeWidth="2" opacity="0.65" />
        <line x1="420" y1="138" x2="584" y2="138" stroke="url(#nr-bar-grad)" strokeWidth="2" opacity="0.65" />

        {/* Subtle geometric chevron accents */}
        <path
          d="M42 82L64 56L72 56L50 82L72 108L64 108L42 82Z"
          fill="#22d3ee"
          opacity="0.72"
          filter="url(#nr-glow)"
        />
        <path
          d="M598 82L576 56L568 56L590 82L568 108L576 108L598 82Z"
          fill="#ec4899"
          opacity="0.72"
          filter="url(#nr-glow)"
        />

        {/* Back glow layer */}
        <text
          x="320"
          y="96"
          textAnchor="middle"
          fill="url(#nr-neon-grad)"
          opacity="0.45"
          filter="url(#nr-soft-glow)"
          style={{
            fontFamily: '"Oxanium", system-ui, sans-serif',
            fontWeight: 800,
            fontSize: '82px',
            letterSpacing: '0.1em',
          }}
        >
          NEON RUSH
        </text>

        {/* Crisp foreground neon lockup */}
        <text
          x="320"
          y="96"
          textAnchor="middle"
          fill="url(#nr-rush-grad)"
          stroke="#ffffff"
          strokeWidth="1.2"
          strokeOpacity="0.65"
          filter="url(#nr-glow)"
          style={{
            fontFamily: '"Oxanium", system-ui, sans-serif',
            fontWeight: 800,
            fontSize: '82px',
            letterSpacing: '0.1em',
          }}
        >
          NEON RUSH
        </text>

        {/* Lower razor accent bar */}
        <rect x="148" y="114" width="344" height="3.2" rx="1.6" fill="url(#nr-bar-grad)" filter="url(#nr-glow)" />

        {/* Small clean diamond crest centered on accent bar */}
        <polygon points="320,108 328,115.6 320,123.2 312,115.6" fill="#ecfeff" stroke="#22d3ee" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
