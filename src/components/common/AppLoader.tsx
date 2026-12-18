interface AppLoaderProps {
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  fullScreen?: boolean;
  inline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'h-4 w-4', cross: 'h-2 w-2', stroke: 2.5 },
  sm: { box: 'h-7 w-7', cross: 'h-3 w-3', stroke: 2.25 },
  md: { box: 'h-8 w-8', cross: 'h-3.5 w-3.5', stroke: 2.25 },
} as const;

export function AppLoader({
  label,
  size = 'sm',
  fullScreen = false,
  inline = false,
  className = '',
}: AppLoaderProps) {
  const dims = SIZE_MAP[size];

  const mark = (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${dims.box}`}
      aria-hidden="true"
    >
      {/* Spinning outer arc around compact pharmacy cross */}
      <svg
        viewBox="0 0 32 32"
        className="absolute inset-0 h-full w-full animate-spin text-teal-600"
        fill="none"
      >
        <circle
          cx="16"
          cy="16"
          r="13.5"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth={dims.stroke}
        />
        <path
          d="M16 2.5 A13.5 13.5 0 0 1 29.5 16"
          stroke="currentColor"
          strokeWidth={dims.stroke}
          strokeLinecap="round"
        />
      </svg>

      {/* Small central MedDesk medical cross SVG */}
      <svg
        viewBox="0 0 16 16"
        className={`${dims.cross} text-teal-700`}
        fill="currentColor"
      >
        <rect x="6.2" y="2.2" width="3.6" height="11.6" rx="1" />
        <rect x="2.2" y="6.2" width="11.6" height="3.6" rx="1" />
      </svg>
    </span>
  );

  const content = (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex ${
        inline ? 'flex-row items-center gap-1.5' : 'flex-col items-center justify-center gap-2'
      } text-slate-500 ${className}`}
    >
      {mark}
      {label && (
        <span className={size === 'xs' ? 'text-[11px] font-medium' : 'text-xs font-medium'}>
          {label}
        </span>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4">
        {content}
      </div>
    );
  }

  return content;
}
