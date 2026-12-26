import { TestCard } from '@/components/careers/cards';
import { getSkillTests } from '@/lib/careers';
import { getT } from '@/lib/i18n';
import { canonical } from '@/lib/site-url';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Skill tests'), description: t('Short, free tests that show what you know and which course to start with.'), ...canonical('/skill-tests') };
}

/** Every published skill and placement test (FR-ADV-006). */
export default async function SkillTestsPage() {
  const t = await getT();
  const tests = await getSkillTests();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Skill tests')}</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">{t('Not sure where to start? A short, free test shows what you know and names the course to start with. You can take it as often as you like.')}</p>
      {tests === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the tests just now. Please try again in a moment.')}</p>
      ) : tests.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">{t('Skill tests are coming soon.')}</p>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tests.map((x) => (
            <li key={x.slug}>
              <TestCard test={x} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
