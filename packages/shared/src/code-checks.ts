/**
 * Automatic checks of a lab's code (FR-LRN-011). Each check gives the learner's program some input and says what it should
 * print. The program runs in the learner's browser, sealed off from the site (apps/api, player-checks.ts), and what it
 * printed is sent to the server, which compares it with the course package: the output a hidden check expects never
 * reaches the learner. The page completes when every check passes.
 *
 * The program runs on the learner's own computer, so someone set on it could send output their program never printed. The
 * checks are for learning; like the sample solution, which learners can open, they don't stop a determined cheat.
 */

/** One check of a lab, as the course builder keeps it and the course package has it. */
export interface CodeCheck {
  /** What it checks, such as "Works with one number"; learners see it. */
  name: string;
  /** What the program reads, one line for each input. */
  input?: string;
  /** What the program should print. */
  expected: string;
  /** 'contains': the expected text only has to be somewhere in what is printed. Left out: the whole output must match. */
  match?: 'contains';
  /** Learners see only its name and whether it passed. */
  hidden?: true;
}

export const CHECK_LIMITS = {
  perPage: 10,
  name: 120,
  input: 2000,
  expected: 4000,
  /** The most a program may print in one check, in characters. */
  output: 10_000,
  /** The longest an error message kept, in characters. */
  error: 1000,
  /** The longest a program may run in one check. */
  seconds: 10,
} as const;

/** What a learner's program did in one check: what it printed, and the error that stopped it, if one did. */
export interface CheckRun {
  output: string;
  error?: string | null;
}

/** A check as an enrolled learner's player gets it: a hidden one without the output it expects. */
export type LearnerCheck = Omit<CodeCheck, 'expected'> & { expected?: string };

/** POST /api/learning/player/:slug/checks: which checks passed, and the course progress as POST progress returns it. */
export interface CheckResultReply {
  results: boolean[];
  passed: number;
  total: number;
  allPassed: boolean;
  progressPct: number;
  pageCompleted: boolean;
  completedAt: string | null;
}

export const newCheck = (): CodeCheck => ({ name: '', input: '', expected: '' });

/**
 * Whether a run passes a check: it ended without an error and printed what was expected. Spaces at the ends of lines, and
 * empty lines before and after, don't count. Self-contained, as its text is also used in the player for previews.
 */
export function checkPasses(check: { expected?: string; match?: string }, run: { output: string; error?: string | null }): boolean {
  const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '');
  const wanted = tidy(check.expected ?? '');
  const printed = tidy(run.output);
  if (run.error || !wanted) return false;
  return check.match === 'contains' ? printed.includes(wanted) : printed === wanted;
}

/** A page's checks as its course package has them (only well-formed ones). */
export function checksOf(page: { checks?: unknown }): CodeCheck[] {
  if (!Array.isArray(page.checks)) return [];
  return (page.checks as Record<string, unknown>[])
    .filter((c) => c && typeof c === 'object' && typeof c.expected === 'string')
    .map((c) => ({
      name: typeof c.name === 'string' ? c.name : '',
      ...(typeof c.input === 'string' && c.input ? { input: c.input } : {}),
      expected: c.expected as string,
      ...(c.match === 'contains' ? { match: 'contains' as const } : {}),
      ...(c.hidden === true ? { hidden: true as const } : {}),
    }));
}

/** A check without the output it expects, if it is hidden. */
export function hideExpected(check: CodeCheck): LearnerCheck {
  if (!check.hidden) return check;
  const { expected: _expected, ...rest } = check;
  return rest;
}

/** Why what a learner's player sent can't be compared, or null when it can. */
export function checkRunsProblem(runs: unknown): string | null {
  if (!Array.isArray(runs)) return 'Send what the program printed in each check.';
  for (const [i, r] of (runs as Record<string, unknown>[]).entries()) {
    if (!r || typeof r !== 'object' || typeof r.output !== 'string') return `Check ${i + 1} has no output.`;
    if (r.output.length > CHECK_LIMITS.output) return `The output of check ${i + 1} is longer than ${CHECK_LIMITS.output} characters.`;
    if (r.error !== undefined && r.error !== null && (typeof r.error !== 'string' || r.error.length > CHECK_LIMITS.error)) return `The error of check ${i + 1} is not a short text.`;
  }
  return null;
}
