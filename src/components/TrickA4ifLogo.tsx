import React from 'react';

interface TrickA4ifLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  onClick?: () => void;
  title?: string;
}

const SIZE_MAP = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

export const TrickA4ifLogo: React.FC<TrickA4ifLogoProps> = ({
  className = '',
  size = 'md',
  showText = false,
  onClick,
  title,
}) => {
  const iconNode = (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${SIZE_MAP[size]} shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="trickA4ifBgGrad" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#070d18" />
          <stop offset="55%" stopColor="#0b1b26" />
          <stop offset="100%" stopColor="#050811" />
        </linearGradient>
        <linearGradient id="trickA4ifAccentGrad" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="50%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        fill="url(#trickA4ifBgGrad)"
        stroke="url(#trickA4ifAccentGrad)"
        strokeWidth="2.4"
      />
      <path
        d="M32 10L51 21V43L32 54L13 43V21L32 10Z"
        stroke="url(#trickA4ifAccentGrad)"
        strokeOpacity="0.32"
        strokeWidth="1.5"
      />
      <path
        d="M20 22.5H33M26.5 22.5V41.5M34.5 41.5L40.5 22.5L46.5 41.5M36.5 35.5H44.5"
        stroke="url(#trickA4ifAccentGrad)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title || 'TRICK A4IF Logo'}
        className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-2xl select-none cursor-pointer"
      >
        {iconNode}
        {showText && (
          <span className="font-display font-bold tracking-tight text-slate-100 text-sm whitespace-nowrap">
            TRICK <span className="text-emerald-400">A4IF</span>
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-2.5 select-none" title={title}>
      {iconNode}
      {showText && (
        <span className="font-display font-bold tracking-tight text-slate-100 text-sm whitespace-nowrap">
          TRICK <span className="text-emerald-400">A4IF</span>
        </span>
      )}
    </div>
  );
};
