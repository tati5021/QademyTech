/** Server-side reads of the public catalog API (FR-DSC-001, FR-DSC-004). */
import type { CategoryNode, CourseDetail, CourseList } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** The catalog couldn't be reached (API down); pages show a friendly message instead of failing. */
export class CatalogUnavailable extends Error {}

async function get<T>(path: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  } catch {
    throw new CatalogUnavailable(path);
  }
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new CatalogUnavailable(`${res.status} ${path}`);
  return (await res.json()) as T;
}

export const getCategories = async () => (await get<CategoryNode[]>('/catalog/categories')) ?? [];

/** The home page's rows of real courses (FR-DSC-007). */
export const getHome = () => get<import('@qademy/shared').HomeSections>('/catalog/home');

/** A published landing page (FR-ADM-010); null when there is none at this address. */
export const getLandingPage = (slug: string) => get<import('@qademy/shared').LandingPage>(`/catalog/pages/${encodeURIComponent(slug)}`);

export interface CourseFilters {
  category?: string;
  sub?: string;
  level?: string;
  q?: string;
  /** A topic link from the footer: whole-word search; nothing found means the topic is coming soon. */
  topic?: string;
  sort?: string;
  /** FR-DSC-003: free or paid, the lowest rating, study time in hours, and the course language. */
  price?: string;
  rating?: string;
  duration?: string;
  language?: string;
  /**
   * FR-ACC-007: in a /courses link, "all" shows every language instead of the person's course languages; to the API,
   * those languages ("en,hi").
   */
  languages?: string;
}

const NO_FACETS: CourseList['facets'] = { level: [], price: [], rating: [], duration: [], language: [] };

export async function getCourses(filters: CourseFilters) {
  const params = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1]));
  return (await get<CourseList>(`/catalog/courses?${params}`)) ?? { total: 0, courses: [], facets: NO_FACETS };
}

export const getCourse = (slug: string) => get<CourseDetail>(`/catalog/courses/${encodeURIComponent(slug)}`);

// ------------------------------------------------------------------------------------------------ formatting

/** "Free", or the price in its currency (prices are stored in minor units). */
export function formatCoursePrice(priceMinor: number, currency: string) {
  if (priceMinor === 0) return 'Free';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(priceMinor / 100);
}

/** Rounded study time: "45 min", "4 hours", "14 hours". */
export function formatHours(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

export { formatDuration } from '@qademy/shared';

export const formatMonth = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(iso)) : null;

export const plural = (n: number, word: string) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;

/** A certificate, for its public page (no session needed); null if there is no certificate with this code. */
export async function getCertificate(code: string): Promise<import('@qademy/shared').CertificateView | null> {
  try {
    const res = await fetch(`${API_URL}/certificates/${encodeURIComponent(code)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as import('@qademy/shared').CertificateView;
  } catch {
    return null;
  }
}

/** A course language's name in English, such as "English" for "en". */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}
