/**
 * Original line-art illustration for the sign-up page: a learner offering a book to a big "portal" of
 * learning icons, and a second learner on a stack of books with a laptop. Ink on white with small brand
 * accents (teal, amber). Decorative.
 */

const INK = 'var(--gray-900)';

/** A limb drawn as an outlined stroke: ink outline with a coloured core. */
function Limb({ d, fill = 'var(--white)', width = 15 }: { d: string; fill?: string; width?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={fill} strokeWidth={width - 6} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

export function SignupIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 520" className={className} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="su-dots" width="7" height="7" patternUnits="userSpaceOnUse">
          <rect width="7" height="7" fill="var(--white)" />
          <circle cx="3.5" cy="3.5" r="1.3" fill={INK} />
        </pattern>
        <pattern id="su-stripes" width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="var(--white)" />
          <rect width="10" height="4" fill={INK} />
        </pattern>
        <pattern id="su-checks" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="var(--white)" />
          <rect width="8" height="8" fill={INK} />
          <rect x="8" y="8" width="8" height="8" fill={INK} />
        </pattern>
        <pattern id="su-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="var(--white)" />
          <rect width="2.5" height="8" fill={INK} />
        </pattern>
      </defs>

      <g stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {/* ------------------------------------------------ the portal */}
        <circle cx="330" cy="240" r="190" fill="var(--white)" />
        <circle cx="330" cy="240" r="172" fill="none" strokeDasharray="2 12" strokeWidth="2.5" />

        {/* code window */}
        <rect x="222" y="104" width="118" height="80" rx="10" fill="var(--white)" />
        <path d="M222 124h118" />
        <circle cx="236" cy="114" r="2.5" fill={INK} />
        <circle cx="246" cy="114" r="2.5" fill={INK} />
        <path d="M262 142l-14 12 14 12M300 142l14 12-14 12M287 138l-12 32" fill="none" />

        {/* play button */}
        <circle cx="420" cy="140" r="34" fill="var(--teal-600)" />
        <path d="M410 124v32l26-16z" fill="var(--white)" />

        {/* atom */}
        <g fill="none">
          <ellipse cx="392" cy="232" rx="46" ry="17" />
          <ellipse cx="392" cy="232" rx="46" ry="17" transform="rotate(60 392 232)" />
          <ellipse cx="392" cy="232" rx="46" ry="17" transform="rotate(-60 392 232)" />
        </g>
        <circle cx="392" cy="232" r="8" fill="var(--amber-400)" />

        {/* bar chart */}
        <rect x="304" y="351" width="20" height="44" rx="3" fill="var(--white)" />
        <rect x="332" y="323" width="20" height="72" rx="3" fill="url(#su-stripes)" />
        <rect x="360" y="361" width="20" height="34" rx="3" fill="var(--white)" />
        <path d="M296 395h94" />

        {/* shapes tile */}
        <rect x="196" y="270" width="126" height="54" rx="10" fill="url(#su-dots)" />
        <rect x="206" y="278" width="106" height="38" rx="7" fill="var(--white)" />
        <path d="M228 306l12-20 12 20z" fill="none" />
        <circle cx="266" cy="297" r="10" fill="none" />
        <rect x="284" y="287" width="18" height="18" rx="2" fill={INK} />

        {/* cursor */}
        <path d="M268 200l8 36 9-12 15 15 7-7-15-15 12-9z" fill={INK} />

        {/* certificate */}
        <rect x="212" y="336" width="74" height="50" rx="6" fill="var(--white)" />
        <path d="M224 352h32M224 362h46M224 372h24" fill="none" strokeWidth="2.5" />
        <circle cx="272" cy="376" r="10" fill="var(--amber-400)" />

        {/* ------------------------------------------------ learner 1: standing, offering a book */}
        {/* legs */}
        <rect x="104" y="300" width="22" height="146" rx="6" fill={INK} />
        <rect x="134" y="300" width="22" height="146" rx="6" fill={INK} />
        {/* shoes */}
        <path d="M100 446h34a12 12 0 0 1 12 12v4h-46z" fill="var(--white)" />
        <path d="M130 446h34a12 12 0 0 1 12 12v4h-46z" fill="var(--white)" />
        <path d="M108 454h16M138 454h16" fill="none" strokeWidth="2" />
        {/* torso */}
        <rect x="96" y="186" width="68" height="122" rx="22" fill="url(#su-stripes)" />
        {/* back arm */}
        <Limb d="M108 206 L96 278" />
        {/* front arm reaching to the portal */}
        <Limb d="M152 206 L184 244 L214 226" />
        {/* open book in hand */}
        <path d="M206 206l26 -8v30l-26 8z" fill="var(--white)" />
        <path d="M206 206l-24 -6v30l24 6z" fill="var(--white)" />
        <path d="M188 210l12 3M188 218l12 3M212 210l12 -3M212 218l12 -3" fill="none" strokeWidth="2" />
        {/* neck and head */}
        <rect x="121" y="166" width="18" height="24" rx="6" fill="var(--white)" />
        <circle cx="130" cy="146" r="24" fill="var(--white)" />
        <path d="M106 146a24 24 0 0 1 48 -6c-10 -2 -22 -10 -26 -16c-4 10 -12 18 -22 22z" fill={INK} />
        <circle cx="140" cy="150" r="2.5" fill={INK} stroke="none" />
        <path d="M146 160c-3 3 -7 4 -10 3" fill="none" strokeWidth="2.5" />

        {/* ------------------------------------------------ learner 2: on a stack of books with a laptop */}
        {/* books */}
        <rect x="438" y="432" width="134" height="30" rx="4" fill="var(--white)" />
        <path d="M452 432v30" fill="none" />
        <rect x="448" y="402" width="116" height="30" rx="4" fill="url(#su-hatch)" />
        <rect x="442" y="372" width="126" height="30" rx="4" fill="var(--white)" />
        <rect x="442" y="382" width="126" height="10" fill="var(--teal-600)" />
        {/* torso */}
        <rect x="486" y="282" width="58" height="94" rx="18" fill="url(#su-checks)" />
        {/* thighs and lower legs, hanging in front of the books */}
        <rect x="448" y="352" width="84" height="22" rx="11" fill={INK} />
        <rect x="448" y="360" width="22" height="82" rx="8" fill={INK} />
        <path d="M444 442h30a10 10 0 0 1 10 10v4h-40z" fill="var(--white)" />
        {/* laptop on the lap */}
        <path d="M430 300l60 -8 6 52 -60 8z" fill="var(--white)" />
        <circle cx="462" cy="324" r="6" fill="var(--amber-400)" />
        <rect x="430" y="346" width="70" height="8" rx="3" fill={INK} />
        {/* arm to the keyboard */}
        <Limb d="M500 300 L478 338 L452 344" />
        {/* neck and head */}
        <rect x="506" y="262" width="18" height="24" rx="6" fill="var(--white)" />
        <circle cx="514" cy="244" r="22" fill="var(--white)" />
        <path d="M492 244a22 22 0 0 1 44 0c-6 -4 -12 -12 -14 -18c-8 8 -20 14 -30 18z" fill={INK} />
        <path d="M534 236c14 4 20 18 14 34c-6 -10 -12 -16 -18 -18z" fill={INK} />
        <circle cx="504" cy="248" r="2.5" fill={INK} stroke="none" />

        {/* ------------------------------------------------ sparkles and accents */}
        <path d="M70 92v24M58 104h24M560 120v18M551 129h18M196 470v16M188 478h16" fill="none" strokeWidth="2.5" />
        <circle cx="548" cy="60" r="14" fill="var(--amber-400)" />
        <circle cx="62" cy="230" r="8" fill="none" strokeWidth="2.5" />
      </g>
    </svg>
  );
}
