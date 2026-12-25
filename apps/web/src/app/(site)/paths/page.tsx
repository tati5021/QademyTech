import type { LearningPathSummary } from '@qademy/shared';
import { PathCard } from '@/components/paths/path-card';
import { getLearningPaths } from '@/lib/catalog';
import { canonical } from '@/lib/site-url';

export const metadata = { title: 'Learning paths', description: 'Courses in the order to take them, with one certificate for the whole path.', ...canonical('/paths') };

/** Every published learning path (FR-CRT-004). */
export default async function LearningPathsPage() {
  let paths: LearningPathSummary[] | null = null;
  try {
    paths = await getLearningPaths();
  } catch {
    // The API is down: said below.
  }
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Learning paths</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">Courses chosen to go together, in the order to take them. Complete every course of a path to earn one combined certificate, as well as each course’s own.</p>
      {paths === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the learning paths just now. Please try again in a moment.</p>
      ) : paths.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">Learning paths are coming soon.</p>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {paths.map((p) => (
            <li key={p.slug}>
              <PathCard path={p} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
