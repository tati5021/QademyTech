/**
 * Flat brand-palette illustrations used as stand-in course and category images until real
 * thumbnails are uploaded. Each `art` is a small composition of rounded shapes.
 */
export type ThumbArt = 'code' | 'data' | 'ai' | 'cloud' | 'business' | 'design';

const scenes: Record<ThumbArt, { bg: string; body: React.ReactNode }> = {
  code: {
    bg: 'var(--gray-900)',
    body: (
      <>
        <rect x="36" y="36" width="248" height="108" rx="12" fill="var(--teal-900)" />
        <rect x="56" y="58" width="44" height="8" rx="4" fill="var(--teal-300)" />
        <rect x="108" y="58" width="90" height="8" rx="4" fill="var(--gray-300)" />
        <rect x="72" y="78" width="70" height="8" rx="4" fill="var(--amber-400)" />
        <rect x="150" y="78" width="60" height="8" rx="4" fill="var(--gray-300)" />
        <rect x="72" y="98" width="110" height="8" rx="4" fill="var(--teal-300)" />
        <rect x="56" y="118" width="30" height="8" rx="4" fill="var(--gray-300)" />
      </>
    ),
  },
  data: {
    bg: 'var(--amber-100)',
    body: (
      <>
        <rect x="48" y="110" width="28" height="40" rx="4" fill="var(--teal-400)" />
        <rect x="88" y="84" width="28" height="66" rx="4" fill="var(--teal-600)" />
        <rect x="128" y="60" width="28" height="90" rx="4" fill="var(--teal-700)" />
        <rect x="168" y="38" width="28" height="112" rx="4" fill="var(--gray-900)" />
        <circle cx="252" cy="64" r="28" fill="var(--amber-400)" />
        <rect x="226" y="110" width="56" height="40" rx="8" fill="var(--white)" />
      </>
    ),
  },
  ai: {
    bg: 'var(--teal-100)',
    body: (
      <>
        <circle cx="160" cy="90" r="54" fill="var(--teal-600)" />
        <circle cx="160" cy="90" r="22" fill="var(--amber-400)" />
        <circle cx="72" cy="52" r="12" fill="var(--white)" />
        <circle cx="252" cy="58" r="16" fill="var(--teal-300)" />
        <circle cx="86" cy="138" r="18" fill="var(--teal-300)" />
        <circle cx="246" cy="134" r="10" fill="var(--white)" />
        <path d="M84 60 L122 78 M236 66 L206 78 M102 130 L126 112 M238 128 L204 104" stroke="var(--teal-700)" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
  cloud: {
    bg: 'var(--teal-50)',
    body: (
      <>
        <rect x="70" y="72" width="180" height="64" rx="32" fill="var(--teal-600)" />
        <circle cx="130" cy="74" r="34" fill="var(--teal-600)" />
        <circle cx="186" cy="66" r="42" fill="var(--teal-600)" />
        <rect x="112" y="98" width="96" height="10" rx="5" fill="var(--teal-200)" />
        <rect x="132" y="116" width="56" height="10" rx="5" fill="var(--amber-400)" />
        <circle cx="268" cy="40" r="12" fill="var(--amber-400)" />
      </>
    ),
  },
  business: {
    bg: 'var(--gray-100)',
    body: (
      <>
        <rect x="48" y="40" width="140" height="100" rx="10" fill="var(--white)" />
        <rect x="64" y="58" width="60" height="10" rx="5" fill="var(--teal-600)" />
        <rect x="64" y="78" width="104" height="8" rx="4" fill="var(--gray-300)" />
        <rect x="64" y="94" width="88" height="8" rx="4" fill="var(--gray-300)" />
        <rect x="64" y="114" width="40" height="12" rx="6" fill="var(--amber-400)" />
        <circle cx="242" cy="72" r="26" fill="var(--teal-700)" />
        <rect x="210" y="104" width="64" height="40" rx="20" fill="var(--teal-700)" />
      </>
    ),
  },
  design: {
    bg: 'var(--amber-50)',
    body: (
      <>
        <rect x="44" y="36" width="104" height="108" rx="12" fill="var(--teal-600)" />
        <circle cx="210" cy="70" r="36" fill="var(--amber-400)" />
        <rect x="176" y="114" width="104" height="30" rx="15" fill="var(--teal-300)" />
        <rect x="64" y="58" width="64" height="8" rx="4" fill="var(--teal-100)" />
        <rect x="64" y="76" width="40" height="8" rx="4" fill="var(--teal-100)" />
      </>
    ),
  },
};

// Hero and banner compositions reuse the same vocabulary at a larger scale.
export type HeroArt = 'learn' | 'certificate' | 'teach';

export function CourseThumb({ art, className = '' }: { art: ThumbArt; className?: string }) {
  const s = scenes[art];
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} aria-hidden="true">
      <rect width="320" height="180" fill={s.bg} />
      {s.body}
    </svg>
  );
}

export function HeroArtwork({ art }: { art: HeroArt }) {
  return (
    <svg viewBox="0 0 560 360" preserveAspectRatio="xMidYMid meet" className="block h-full w-full" aria-hidden="true">
      <rect width="560" height="360" fill="var(--teal-100)" />
      {art === 'learn' && (
        <>
          <rect x="300" y="40" width="220" height="280" rx="16" fill="var(--teal-600)" />
          <circle cx="410" cy="150" r="62" fill="none" stroke="var(--white)" strokeWidth="24" />
          <path d="M432 172 L482 222" stroke="var(--amber-400)" strokeWidth="24" strokeLinecap="round" />
          <rect x="60" y="230" width="200" height="90" rx="16" fill="var(--white)" />
          <rect x="84" y="254" width="120" height="12" rx="6" fill="var(--teal-600)" />
          <rect x="84" y="278" width="150" height="10" rx="5" fill="var(--gray-300)" />
          <circle cx="120" cy="120" r="44" fill="var(--amber-400)" />
        </>
      )}
      {art === 'certificate' && (
        <>
          <rect x="250" y="60" width="270" height="200" rx="14" fill="var(--white)" />
          <rect x="280" y="96" width="120" height="14" rx="7" fill="var(--teal-600)" />
          <rect x="280" y="126" width="200" height="10" rx="5" fill="var(--gray-300)" />
          <rect x="280" y="148" width="170" height="10" rx="5" fill="var(--gray-300)" />
          <circle cx="460" cy="210" r="30" fill="var(--amber-400)" />
          <path d="M446 236 L440 280 L460 268 L480 280 L474 236" fill="var(--amber-500)" />
          <circle cx="120" cy="110" r="50" fill="var(--teal-600)" />
          <rect x="60" y="210" width="140" height="90" rx="45" fill="var(--teal-300)" />
        </>
      )}
      {art === 'teach' && (
        <>
          <rect x="230" y="50" width="290" height="180" rx="16" fill="var(--gray-900)" />
          <path d="M350 110 L410 140 L350 170 Z" fill="var(--amber-400)" />
          <rect x="300" y="250" width="150" height="16" rx="8" fill="var(--teal-600)" />
          <circle cx="120" cy="140" r="56" fill="var(--teal-600)" />
          <rect x="56" y="220" width="128" height="100" rx="50" fill="var(--teal-700)" />
          <circle cx="210" cy="300" r="20" fill="var(--amber-400)" />
        </>
      )}
    </svg>
  );
}
