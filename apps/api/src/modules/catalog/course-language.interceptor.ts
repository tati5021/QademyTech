import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { inReadersLanguage, parseTranslations, SITE_LANGUAGE_COOKIE, siteLanguage, type SiteLanguage, type TranslatedCourse } from '@qademy/shared';
import { from, map, of, switchMap, type Observable } from 'rxjs';
import { readCookie, type HttpRequest } from '../auth/session.service';

/** Where the course's own words are needed: building, reviewing and administering courses, certificates, and a copy of one's data. */
const OWN_WORDS = /^\/api\/(studio|admin|instructor|certificates|account\/(export|data))(\/|$|\?)/;

/** The language someone reads Qademy in. */
export const readerLanguage = (req: HttpRequest): SiteLanguage => siteLanguage(readCookie(req, SITE_LANGUAGE_COOKIE));

/** How long another API process may go on showing the translations from before a course was published, in ms. */
const KEEP_MS = 30_000;

/**
 * Course titles and descriptions in the language someone reads Qademy in (FR-ADV-008), in one place for every page that
 * names a course: the catalog, search, the cart, My learning and so on. What each service answers is in the course's own
 * words; this puts the published translation in on its way out.
 */
@Injectable()
export class CourseLanguageInterceptor implements NestInterceptor {
  private static kept = new Map<SiteLanguage, { at: number; courses: Promise<Map<string, TranslatedCourse>> }>();

  /** Called when a course is published or removed, so its new words show at once. */
  static forget(): void {
    this.kept.clear();
  }

  private static async read(language: SiteLanguage): Promise<Map<string, TranslatedCourse>> {
    const rows = await prisma.course.findMany({ where: { NOT: { translations: { equals: {} } } }, select: { slug: true, title: true, language: true, translations: true } });
    const out = new Map<string, TranslatedCourse>();
    for (const row of rows) {
      if (row.language === language) continue;
      let translation;
      try {
        translation = parseTranslations(row.translations)[language];
      } catch {
        continue; // Unreadable: the course is shown in its own words.
      }
      if (translation?.title) out.set(row.slug, { title: row.title, translation });
    }
    return out;
  }

  private static courses(language: SiteLanguage): Promise<Map<string, TranslatedCourse>> {
    const kept = this.kept.get(language);
    if (kept && Date.now() - kept.at < KEEP_MS) return kept.courses;
    // A failed read isn't kept, and the page is shown without translations.
    const courses = this.read(language).catch(() => {
      this.kept.delete(language);
      return new Map<string, TranslatedCourse>();
    });
    this.kept.set(language, { at: Date.now(), courses });
    return courses;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<HttpRequest & { originalUrl: string }>();
    if (OWN_WORDS.test(req.originalUrl)) return next.handle();
    const language = readerLanguage(req);
    return next.handle().pipe(
      switchMap((answer) => (answer && typeof answer === 'object' ? from(CourseLanguageInterceptor.courses(language)).pipe(map((courses) => inReadersLanguage(answer, courses))) : of(answer))),
    );
  }
}
