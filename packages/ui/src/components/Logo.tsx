// TimeLAB mark (docs/design/system/logo.svg), inline so it follows the theme.
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="TimeLAB" role="img">
      <rect width="32" height="32" rx="8" fill="var(--pri)" />
      <rect x="7" y="7" width="8" height="8" rx="2" fill="#fff" />
      <rect x="17" y="7" width="8" height="8" rx="2" fill="#fff" opacity=".55" />
      <rect x="7" y="17" width="8" height="8" rx="2" fill="#fff" opacity=".55" />
      <path d="M17 25 V19 a2 2 0 0 1 2-2 h0 A8 8 0 0 1 25 25 z" fill="#fff" />
    </svg>
  );
}
