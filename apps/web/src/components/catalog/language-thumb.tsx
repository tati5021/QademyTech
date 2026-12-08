/**
 * Stand-in course image for the programming-language courses until real thumbnails are uploaded:
 * an editor window with the language's mark and a short code-like pattern, in brand colors.
 * Each subcategory has its own color so a list of courses is easy to scan.
 */
const looks: Record<string, { bg: string; panel: string; mark: string; label: string }> = {
  python: { bg: 'var(--teal-800)', panel: 'var(--teal-900)', mark: 'var(--amber-400)', label: 'Py' },
  c: { bg: 'var(--gray-700)', panel: 'var(--gray-900)', mark: 'var(--teal-300)', label: 'C' },
  cpp: { bg: 'var(--teal-600)', panel: 'var(--teal-900)', mark: 'var(--white)', label: 'C++' },
  javascript: { bg: 'var(--amber-400)', panel: 'var(--gray-900)', mark: 'var(--amber-400)', label: 'JS' },
};
const fallback = { bg: 'var(--gray-900)', panel: 'var(--teal-900)', mark: 'var(--teal-300)', label: '</>' };

/** Lines of the code pattern: [indent, width, color] in a 320x180 box. */
const lines: [number, number, string][] = [
  [0, 64, 'var(--teal-300)'],
  [16, 96, 'var(--gray-300)'],
  [16, 52, 'var(--amber-400)'],
  [32, 80, 'var(--gray-300)'],
  [0, 36, 'var(--teal-300)'],
];

export function LanguageThumb({ subcategory, level, className = '' }: { subcategory?: string; level?: number; className?: string }) {
  const look = looks[subcategory ?? ''] ?? fallback;
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} aria-hidden="true">
      <rect width="320" height="180" fill={look.bg} />
      <rect x="24" y="24" width="272" height="132" rx="12" fill={look.panel} />
      <circle cx="44" cy="42" r="4" fill="var(--gray-600)" />
      <circle cx="58" cy="42" r="4" fill="var(--gray-600)" />
      <circle cx="72" cy="42" r="4" fill="var(--gray-600)" />
      {lines.map(([x, w, c], i) => (
        <rect key={i} x={44 + x} y={62 + i * 16} width={w} height="7" rx="3.5" fill={c} opacity="0.85" />
      ))}
      <text
        x="272"
        y="138"
        textAnchor="end"
        fill={look.mark}
        style={{ font: '800 56px var(--font-display)', letterSpacing: '-0.03em' }}
      >
        {look.label}
      </text>
      {/* Level as a row of up to three bars: 1 beginner, 2 intermediate, 3 advanced. */}
      {level !== undefined &&
        [0, 1, 2].map((i) => (
          <rect key={i} x={232 + i * 14} y="38" width="10" height="8" rx="2" fill={i < level ? look.mark : 'var(--gray-600)'} />
        ))}
    </svg>
  );
}

export const levelBars: Record<string, number> = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3, ALL_LEVELS: 0 };
