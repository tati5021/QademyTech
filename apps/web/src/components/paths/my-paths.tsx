import Link from 'next/link';
import type { MyLearningPaths } from '@qademy/shared';
import { formatMonth } from '@/lib/course-format';
import { PathCard } from './path-card';

/** In My learning: the certificates earned for whole learning paths, and the paths whose courses the learner has begun (FR-CRT-004). */
export function MyPaths({ data }: { data: MyLearningPaths }) {
  if (!data.certificates.length && !data.begun.length) return null;
  return (
    <section aria-labelledby="my-paths" className="mt-12">
      <h2 id="my-paths" className="font-display text-h3">
        Learning paths
      </h2>
      <p className="mt-1 text-body text-text-secondary">Complete every course of a path to earn its combined certificate.</p>
      {data.certificates.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label="Path certificates">
          {data.certificates.map((c) => (
            <li key={c.code} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-border p-4">
              <span className="min-w-0 break-words">
                <span className="font-semibold">{c.title}</span> <span className="text-body-sm text-success-600">Earned {formatMonth(c.issuedAt)}</span>
              </span>
              <Link href={`/certificates/${c.code}`} className="text-body-sm font-semibold text-primary underline underline-offset-2">
                View certificate<span className="sr-only"> for {c.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.begun.length > 0 && (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Paths you have begun">
          {data.begun.map((p) => (
            <li key={p.slug}>
              <PathCard path={p} heading="h3" />
            </li>
          ))}
        </ul>
      )}
      <Link href="/paths" className="mt-4 inline-block font-semibold text-primary underline underline-offset-3">
        See all learning paths
      </Link>
    </section>
  );
}
