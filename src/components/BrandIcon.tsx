export function BrandIcon({
  className = '',
  width,
  height,
  label,
}: {
  className?: string;
  width?: number;
  height?: number;
  label?: string;
}) {
  const hasLabel = Boolean(label);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 535 535"
      width={width}
      height={height}
      fillRule="evenodd"
      clipRule="evenodd"
      className={className || undefined}
      focusable="false"
      role={hasLabel ? 'img' : undefined}
      aria-label={hasLabel ? label : undefined}
      aria-hidden={hasLabel ? undefined : true}
    >
      <circle fill="var(--brand-mid, #249bb3)" cx="486" cy="257" r="44" />
      <circle fill="var(--brand-mid, #249bb3)" cx="486" cy="370" r="44" />
      <circle fill="var(--brand-mid, #249bb3)" cx="486" cy="143" r="44" />
      <path
        fill="var(--brand-base, #11161f)"
        stroke="var(--brand-tab, #7bc6d4)"
        strokeWidth="17"
        strokeMiterlimit="22.9256"
        d="M12 62l0 410c0,12 8,27 16,34 9,8 21,14 34,14l373 0c26,0 50,-23 50,-50l0 -406c0,-10 -4,-20 -9,-27 -1,-2 -2,-2 -3,-4 -8,-10 -22,-19 -36,-19l-377 0c-23,0 -48,24 -48,48z"
      />
      <path
        fill="var(--brand-bright, #5fd4e8)"
        d="M231 130c-42,3 -77,42 -83,89 -5,37 10,74 -23,107 -5,5 -19,19 -19,26 0,15 11,28 26,28l229 0c14,0 25,-10 25,-24 1,-17 -11,-22 -18,-29 -8,-9 -14,-19 -18,-32 -12,-33 8,-86 -25,-127 -13,-16 -36,-36 -63,-38 -1,-18 -2,-29 -16,-29 -13,0 -15,16 -15,29z"
      />
      <path fill="var(--brand-mid, #249bb3)" d="M334 122c0,24 37,34 44,97 3,25 0,33 19,33 37,0 -13,-140 -53,-140 -6,0 -10,4 -10,10z" />
      <path fill="var(--brand-mid, #249bb3)" d="M243 433c36,0 45,-18 56,-41l-105 0c6,22 25,42 49,41z" />
      <path fill="var(--brand-mid, #249bb3)" d="M158 122c0,24 -38,34 -44,97 -3,25 0,33 -19,33 -38,0 12,-140 52,-140 7,0 11,4 11,10z" />
    </svg>
  );
}

export function BrandWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`brand-wordmark${className ? ` ${className}` : ''}`}>
      <span className="brand-wordmark__prefix">Cyber</span>
      <span className="brand-wordmark__suffix">Go</span>
    </span>
  );
}
