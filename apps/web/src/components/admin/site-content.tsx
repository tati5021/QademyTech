'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import {
  BANNER_ART_LABEL,
  BANNER_ARTS,
  bannerProblem,
  cleanBanner,
  cleanLandingPage,
  landingAddress,
  landingAddressProblem,
  landingPageProblem,
  SITE_LIMITS,
  type AdminBanner,
  type AdminLandingPage,
  type BannerArt,
  type BannerInput,
  type LandingPageInput,
  type PickedCourse,
  type SiteContent,
} from '@qademy/shared';
import { Field, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { HeroArtwork } from '@/components/home/course-thumb';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { Arrows, card, Check, CoursePicker, DeleteButton, FormButtons, swap } from './parts';

type Send = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body: unknown, done: string) => Promise<boolean>;
type Open = { kind: 'banner' | 'page'; id: string | null } | null;

/** Admin › Site content (FR-ADM-010). Each save replies with everything as it is now, so the screen never drifts. */
export function SiteContentEditor({ initial }: { initial: SiteContent }) {
  const [content, setContent] = useState(initial);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  // A ref, not a disabled state: disabling the arrow just pressed would take the keyboard focus away from it.
  const busy = useRef(false);

  const send: Send = async (method, path, body, done) => {
    if (busy.current) return false;
    busy.current = true;
    setNotice(null);
    try {
      setContent(await studioRequest<SiteContent>(method, `/admin/site-content${path}`, body));
      setNotice({ text: done });
      return true;
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
      return false;
    } finally {
      busy.current = false;
    }
  };
  const show = (next: Open) => {
    setNotice(null);
    setOpen(next);
  };
  const saved = async (work: Promise<boolean>) => {
    if (await work) setOpen(null);
  };
  const fail = (text: string) => setNotice({ text, error: true });

  const { banners, pages } = content;
  const bannerForm = (b: AdminBanner | null) => (
    <BannerForm
      initial={b}
      onCancel={() => setOpen(null)}
      onProblem={fail}
      onSave={(v) => void saved(send(b ? 'PATCH' : 'POST', b ? `/banners/${b.id}` : '/banners', v, `Saved the banner “${v.title}”.`))}
    />
  );
  const pageForm = (p: AdminLandingPage | null) => (
    <LandingPageForm
      initial={p}
      categories={content.categories}
      onCancel={() => setOpen(null)}
      onProblem={fail}
      onSave={(v, slug) =>
        void saved(send(p ? 'PATCH' : 'POST', p ? `/pages/${p.id}` : '/pages', p ? v : { ...v, slug }, v.published ? `Saved “${v.heading}”. It is at /topics/${slug}.` : `Saved “${v.heading}”. It is not published.`))
      }
    />
  );
  const isOpen = (kind: 'banner' | 'page', id: string | null) => open?.kind === kind && open.id === id;

  return (
    <div className="max-w-3xl">
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      <h2 className="font-display text-h3">Home page banners</h2>
      <p className="mt-1 text-body-sm text-text-secondary">Shown at the top of the home page, in this order. At least one always shows.</p>
      <ol className="mt-4 flex flex-col gap-3" aria-label="Home page banners">
        {banners.map((b, i) => (
          <li key={b.id} className={card}>
            {isOpen('banner', b.id) ? (
              bannerForm(b)
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Arrows
                  name={b.title}
                  index={i}
                  count={banners.length}
                  onMove={(by) => void send('PUT', '/banners/order', { ids: swap(banners, i, by).map((x) => x.id) }, `“${b.title}” is now ${i + by + 1} of ${banners.length}.`)}
                />
                <div className="hidden h-14 w-20 shrink-0 overflow-hidden rounded-md sm:block">
                  <HeroArtwork art={b.art} />
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="font-semibold break-words">{b.title}</h3>
                  <p className="text-caption break-all text-text-secondary">
                    {b.visible ? 'Showing' : 'Hidden'} · “{b.buttonLabel}” goes to {b.link}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={smallBtn}
                    aria-label={`${b.visible ? 'Hide' : 'Show'} ${b.title}`}
                    onClick={() => {
                      const { id, ...v } = b;
                      void send('PATCH', `/banners/${id}`, { ...v, visible: !b.visible }, `“${b.title}” is ${b.visible ? 'hidden' : 'showing'} now.`);
                    }}
                  >
                    {b.visible ? 'Hide' : 'Show'}
                  </button>
                  <button type="button" className={smallBtn} aria-label={`Edit ${b.title}`} onClick={() => show({ kind: 'banner', id: b.id })}>
                    Edit
                  </button>
                  <DeleteButton name={b.title} onDelete={() => void send('DELETE', `/banners/${b.id}`, undefined, `Deleted the banner “${b.title}”.`)} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-3">
        {isOpen('banner', null) ? (
          <div className={card}>{bannerForm(null)}</div>
        ) : (
          banners.length < SITE_LIMITS.banners && (
            <button type="button" className={secondaryBtn} onClick={() => show({ kind: 'banner', id: null })}>
              + Banner
            </button>
          )
        )}
      </div>

      <h2 className="mt-12 font-display text-h3">Featured courses</h2>
      <p className="mt-1 mb-4 text-body-sm text-text-secondary">
        The first row of courses on the home page, in this order; at most {SITE_LIMITS.featured}. With none, the row is left out.
      </p>
      <FeaturedCourses
        key={content.featured.map((c) => c.slug).join()}
        initial={content.featured}
        onSave={(courses) => send('PUT', '/featured', { courses }, courses.length ? 'Saved the featured courses.' : 'The home page has no featured courses now.')}
      />

      <h2 className="mt-12 font-display text-h3">Landing pages</h2>
      <p className="mt-1 text-body-sm text-text-secondary">Pages for people who search the web for a topic, each at its own address under /topics/.</p>
      {pages.length === 0 && <p className="mt-4 text-body text-text-secondary">There are no landing pages yet.</p>}
      <ul className="mt-4 flex flex-col gap-3" aria-label="Landing pages">
        {pages.map((p) => (
          <li key={p.id} className={card}>
            {isOpen('page', p.id) ? (
              pageForm(p)
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="font-semibold break-words">{p.heading}</h3>
                  <p className="text-caption break-all text-text-secondary">
                    {p.published ? 'Published' : 'Not published'} ·{' '}
                    <Link href={`/topics/${p.slug}`} className="text-primary underline underline-offset-2">
                      {p.published ? '' : 'Preview '}/topics/{p.slug}
                    </Link>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallBtn} aria-label={`Edit ${p.heading}`} onClick={() => show({ kind: 'page', id: p.id })}>
                    Edit
                  </button>
                  <DeleteButton name={p.heading} onDelete={() => void send('DELETE', `/pages/${p.id}`, undefined, `Deleted the page “${p.heading}”.`)} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        {isOpen('page', null) ? (
          <div className={card}>{pageForm(null)}</div>
        ) : (
          <button type="button" className={secondaryBtn} onClick={() => show({ kind: 'page', id: null })}>
            + Landing page
          </button>
        )}
      </div>
    </div>
  );
}

function BannerForm({ initial, onSave, onCancel, onProblem }: { initial: AdminBanner | null; onSave: (b: BannerInput) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const id = useId();
  const [b, setB] = useState<BannerInput>(() => {
    if (!initial) return { title: '', body: '', buttonLabel: '', link: '/courses', art: 'learn', visible: true };
    const { id: _, ...v } = initial;
    return v;
  });
  const set = (change: Partial<BannerInput>) => setB((old) => ({ ...old, ...change }));
  return (
    <form
      noValidate
      aria-label={initial ? `Edit ${initial.title}` : 'New banner'}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = cleanBanner(b);
        const problem = bannerProblem(v);
        if (problem) onProblem(problem);
        else onSave(v);
      }}
    >
      <Field id={`${id}-title`} title="Title">
        <input id={`${id}-title`} autoFocus className={input} maxLength={SITE_LIMITS.bannerTitle} value={b.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field id={`${id}-body`} title="Text">
        <textarea id={`${id}-body`} rows={3} className={input} maxLength={SITE_LIMITS.bannerBody} value={b.body} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-label`} title="Button">
          <input id={`${id}-label`} className={input} maxLength={SITE_LIMITS.buttonLabel} value={b.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} />
        </Field>
        <Field id={`${id}-link`} title="Button’s link" help="A page on Qademy, such as /courses?category=ai.">
          <input id={`${id}-link`} className={input} maxLength={SITE_LIMITS.link} value={b.link} onChange={(e) => set({ link: e.target.value })} />
        </Field>
      </div>
      <fieldset>
        <legend className={label}>Picture</legend>
        <div className="mt-1.5 flex flex-wrap gap-3">
          {BANNER_ARTS.map((art: BannerArt) => (
            <label key={art} className={`cursor-pointer rounded-md border p-2 text-body-sm focus-within:outline-2 focus-within:outline-focus ${b.art === art ? 'border-primary bg-primary-subtle' : 'border-border'}`}>
              <span className="block h-20 w-32 overflow-hidden rounded-sm">
                <HeroArtwork art={art} />
              </span>
              <span className="mt-1.5 flex items-center gap-2">
                <input type="radio" name={`${id}-art`} className="accent-primary" checked={b.art === art} onChange={() => set({ art })} />
                {BANNER_ART_LABEL[art]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Check checked={b.visible} onChange={(visible) => set({ visible })}>
        Show it on the home page
      </Check>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}

function FeaturedCourses({ initial, onSave }: { initial: PickedCourse[]; onSave: (slugs: string[]) => Promise<boolean> }) {
  const [courses, setCourses] = useState(initial);
  const slugs = courses.map((c) => c.slug);
  const changed = slugs.join() !== initial.map((c) => c.slug).join();
  return (
    <div className={card}>
      <CoursePicker name="Featured courses" value={courses} onChange={setCourses} max={SITE_LIMITS.featured} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={primaryBtn} disabled={!changed} onClick={() => void onSave(slugs)}>
          Save featured courses
        </button>
        {changed && <span className="text-body-sm text-text-secondary">Not saved yet.</span>}
      </div>
    </div>
  );
}

function LandingPageForm({
  initial,
  categories,
  onSave,
  onCancel,
  onProblem,
}: {
  initial: AdminLandingPage | null;
  categories: SiteContent['categories'];
  onSave: (p: LandingPageInput, slug: string) => void;
  onCancel: () => void;
  onProblem: (text: string) => void;
}) {
  const id = useId();
  const [p, setP] = useState(() => ({
    heading: initial?.heading ?? '',
    seoTitle: initial?.seoTitle ?? '',
    seoDescription: initial?.seoDescription ?? '',
    body: initial?.body ?? '',
    category: initial?.category ?? null,
    published: initial?.published ?? false,
  }));
  const [courses, setCourses] = useState<PickedCourse[]>(initial?.courses ?? []);
  // Follows the heading until it is typed in.
  const [address, setAddress] = useState<string | null>(initial?.slug ?? null);
  const slug = address ?? landingAddress(p.heading);
  const set = (change: Partial<typeof p>) => setP((old) => ({ ...old, ...change }));

  return (
    <form
      noValidate
      aria-label={initial ? `Edit ${initial.heading}` : 'New landing page'}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = cleanLandingPage({ ...p, courses: courses.map((c) => c.slug) });
        const problem = landingPageProblem(v) ?? landingAddressProblem(slug.trim());
        if (problem) onProblem(problem);
        else onSave(v, slug.trim());
      }}
    >
      <Field id={`${id}-heading`} title="Heading">
        <input id={`${id}-heading`} autoFocus className={input} maxLength={SITE_LIMITS.pageHeading} value={p.heading} onChange={(e) => set({ heading: e.target.value })} />
      </Field>
      {initial ? (
        <p className="text-body-sm break-all text-text-secondary">Address: /topics/{initial.slug} (it stays, so links to the page keep working)</p>
      ) : (
        <Field id={`${id}-slug`} title="Address" help={`The page will be at /topics/${slug || '…'}. It can’t be changed later.`}>
          <input id={`${id}-slug`} className={input} maxLength={SITE_LIMITS.pageAddress} value={slug} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      )}
      <Field id={`${id}-seo-title`} title="Title for search engines" help={`${p.seoTitle.length} of ${SITE_LIMITS.seoTitle} characters. Also the browser tab’s title.`}>
        <input id={`${id}-seo-title`} className={input} maxLength={SITE_LIMITS.seoTitle} value={p.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} />
      </Field>
      <Field id={`${id}-seo-description`} title="Description for search engines" help={`${p.seoDescription.length} of ${SITE_LIMITS.seoDescription} characters.`}>
        <textarea id={`${id}-seo-description`} rows={2} className={input} maxLength={SITE_LIMITS.seoDescription} value={p.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} />
      </Field>
      <Field id={`${id}-body`} title="Text" help="Leave a blank line between paragraphs. Start a line with ## for a heading.">
        <textarea id={`${id}-body`} rows={8} className={input} maxLength={SITE_LIMITS.pageBody} value={p.body} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <div>
        <p className={`${label} mb-1.5`} aria-hidden>
          Courses on the page
        </p>
        <CoursePicker name="Courses on the page" value={courses} onChange={setCourses} max={SITE_LIMITS.pageCourses} />
      </div>
      <Field id={`${id}-category`} title="Then the courses in" help={`Added after the chosen courses, most learners first, up to ${SITE_LIMITS.pageCourses} in all.`}>
        <select id={`${id}-category`} className={input} value={p.category ?? ''} onChange={(e) => set({ category: e.target.value || null })}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Check checked={p.published} onChange={(published) => set({ published })}>
        Published: anyone can open it
      </Check>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}
