/** Server-side reads of the public catalog API (FR-DSC-001, FR-DSC-004). */
import { cookies } from 'next/headers';
import { SESSION_COOKIE, type CategoryNode, type CourseDetail, type CourseList } from '@qademy/shared';
import { apiFetch } from './api-server';

/** The catalog couldn't be reached (API down); pages show a friendly message instead of failing. */
export class CatalogUnavailable extends Error {}

/** With the session cookie, so signed-in people see the prices of their country (FR-PAY-013). */
async function get<T>(path: string): Promise<T | null> {
  let res: Response;
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    res = await apiFetch(path, session ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } : {});
  } catch {
    throw new CatalogUnavailable(path);
  }
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new CatalogUnavailable(`${res.status} ${path}`);
  return (await res.json()) as T;
}

export const getCategories = async () => (await get<CategoryNode[]>('/catalog/categories')) ?? [];

/** Every public page worth finding (NFR-011). */
export async function getSitemap() {
  const data = await get<import('@qademy/shared').SitemapData>('/catalog/sitemap');
  if (!data) throw new CatalogUnavailable('/catalog/sitemap');
  return data;
}

/** The home page's rows of real courses (FR-DSC-007). */
export const getHome = () => get<import('@qademy/shared').HomeSections>('/catalog/home');

/** The published learning paths, or those a course is part of, and one of them (FR-CRT-004). */
export const getLearningPaths = async (course?: string) => (await get<import('@qademy/shared').LearningPathSummary[]>(`/learning-paths${course ? `?course=${encodeURIComponent(course)}` : ''}`)) ?? [];
export const getLearningPath = (slug: string) => get<import('@qademy/shared').LearningPathView>(`/learning-paths/${encodeURIComponent(slug)}`);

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
  /** FR-ADV-008: courses with subtitles in this language. */
  subtitles?: string;
  /**
   * FR-ACC-007: in a /courses link, "all" shows every language instead of the person's course languages; to the API,
   * those languages ("en,hi").
   */
  languages?: string;
  /** Which page of the results, from 1. */
  page?: string;
}

const NO_FACETS: CourseList['facets'] = { level: [], price: [], rating: [], duration: [], language: [], subtitles: [] };

export async function getCourses(filters: CourseFilters) {
  const params = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1]));
  return (await get<CourseList>(`/catalog/courses?${params}`)) ?? { total: 0, page: 1, pages: 1, courses: [], facets: NO_FACETS };
}

export const getCourse = (slug: string) => get<CourseDetail>(`/catalog/courses/${encodeURIComponent(slug)}`);

/** A certificate, for its public page (no session needed); null if there is no certificate with this code. */
export async function getCertificate(code: string): Promise<import('@qademy/shared').CertificateView | null> {
  try {
    const res = await apiFetch(`/certificates/${encodeURIComponent(code)}`);
    if (!res.ok) return null;
    return (await res.json()) as import('@qademy/shared').CertificateView;
  } catch {
    return null;
  }
}

export * from './course-format';
