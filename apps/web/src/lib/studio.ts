/** Server-side reads for the course builder and course review (the session cookie is passed along). */
import { cookies } from 'next/headers';
import { SESSION_COOKIE, type AffiliateHome, type AffiliateLinkParts, type AffiliatesBoard, type AdminCategory, type AdminCourseRow, type AdminUserDetail, type AdminUserList, type AuditPage, type SystemStatus, type CategoryOption, type DraftDetail, type DraftSummary, type EarningsOverview, type AnnouncementCourse, type CouponsAndSales, type InstructorReviews, type InstructorAnnouncements, type ModerationQueue, type InstructorCoupons, type InstructorDashboard, type InstructorAnalytics, type CourseAnalytics, type AdminDashboard, type InstructorOption, type InstructorStatus, type MyVerification, type PayoutsBoard, type PriceTiersBoard, type QaInbox, type QaInboxDetail, type RevenueShareSettings, type ExamDetail, type ExamList, type SubmissionDetail, type SubmissionList, type TransactionsPage, type ReviewBoard, type VerificationDetail, type VerificationStatus, type VerificationSummary, type TaughtCourse, type CourseVersions, type CourseStudyAids, type HostLiveClasses, type VersionComparison, type SiteContent, type LandingPage, type LearningPathBoard, type NewsletterBoard, type LearningPathView, type InstructorPrograms, type SubscriptionsBoard } from '@qademy/shared';
import { apiFetch } from './api-server';

async function get<T>(path: string): Promise<T | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await apiFetch(path, token ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` } : {});
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** The signed-in instructor's courses; null when the API can't be reached. */
export const getMyDrafts = () => get<DraftSummary[]>('/studio/drafts');

/** One draft (its author, or a reviewer once submitted); null when it isn't there for this user. */
export const getDraft = (id: string) => get<DraftDetail>(`/studio/drafts/${encodeURIComponent(id)}`);

export const getCategories = () => get<CategoryOption[]>('/studio/categories');

/** Courses waiting for review (oldest first), or recently decided ones. */
export const getReviewBoard = () => get<ReviewBoard>('/admin/review/board');
/** Instructor › Announcements (FR-INS-015). */
/** Instructor › Reviews (FR-INS-014): reviews of the instructor's courses, those without a reply first. */
export const getInstructorReviews = (course?: string) => get<InstructorReviews>(`/studio/reviews${course ? `?course=${encodeURIComponent(course)}` : ''}`);

export const getAnnouncementCourses = () => get<AnnouncementCourse[]>('/studio/announcements');
export const getInstructorAnnouncements = (slug: string) => get<InstructorAnnouncements>(`/studio/announcements/${encodeURIComponent(slug)}`);

/** Admin › Reported content (FR-ADM-005). */
export const getModerationQueue = () => get<ModerationQueue>('/admin/moderation');

export const getReviewQueue = (status: 'IN_REVIEW' | 'DONE') => get<DraftSummary[]>(`/admin/review/drafts?status=${status}`);

/** A course's versions (FR-INS-009), for its instructor and reviewers; null when it isn't there for this user. */
export const getHostedLiveClasses = () => get<HostLiveClasses>('/studio/live-classes');
export const getStudyAids = (slug: string) => get<CourseStudyAids>(`/studio/courses/${encodeURIComponent(slug)}/study-aids`);
export const getCourseVersions = (slug: string) => get<CourseVersions>(`/studio/courses/${encodeURIComponent(slug)}/versions`);

/** What changed between two versions (both left out: the newest and the one before), or why they can't be compared. */
export async function compareCourseVersions(slug: string, from?: string, to?: string): Promise<{ comparison: VersionComparison | null; problem: string | null }> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const q = new URLSearchParams();
  if (from) q.set('from', from);
  if (to) q.set('to', to);
  try {
    const res = await apiFetch(`/studio/courses/${encodeURIComponent(slug)}/versions/compare${q.size ? `?${q}` : ''}`, token ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` } : {});
    const body = (await res.json().catch(() => null)) as (VersionComparison & { message?: string; code?: string }) | null;
    if (res.ok && body) return { comparison: body, problem: null };
    // Only one version yet is no problem to show: the list says so.
    if (body?.code === 'VERSIONS_NOTHING_TO_COMPARE' && !from && !to) return { comparison: null, problem: null };
    return { comparison: null, problem: body?.message ?? 'We couldn’t compare these versions just now. Please try again in a moment.' };
  } catch {
    return { comparison: null, problem: 'We couldn’t compare these versions just now. Please try again in a moment.' };
  }
}

/** Published courses the signed-in instructor teaches (built in the builder or assigned by an admin). */
export const getTaughtCourses = () => get<TaughtCourse[]>('/studio/courses');

/** Admin › Courses: every course with its instructor, and the instructors to choose from. */
export const getAdminCourses = () => get<AdminCourseRow[]>('/admin/courses');
export const getInstructors = () => get<InstructorOption[]>('/admin/instructors');

/** Admin › Categories (FR-ADM-002): every category in order, also those without courses. */
export const getAdminCategories = () => get<AdminCategory[]>('/admin/categories');

/** Instructor › Earnings (FR-INS-019): the balance, months, payouts and a page of sales. */
/** Instructor › Dashboard (FR-INS-017): `query` is the period, dates and course. */
export const getDashboard = (query: string) => get<InstructorDashboard>(`/instructor/dashboard${query ? `?${query}` : ''}`);

/** Instructor › Analytics (FR-INS-018): each course's completion, or one course's pages and quizzes; `query` is the period. */
export const getAnalytics = (query: string) => get<InstructorAnalytics>(`/instructor/analytics${query ? `?${query}` : ''}`);
export const getCourseAnalytics = (slug: string, query: string) => get<CourseAnalytics>(`/instructor/analytics/${encodeURIComponent(slug)}${query ? `?${query}` : ''}`);

/** Admin › Dashboard (FR-ADM-008); `query` is the period. */
export const getAdminDashboard = (query: string) => get<AdminDashboard>(`/admin/dashboard${query ? `?${query}` : ''}`);

/** Instructor › Assignments (FR-INS-016): work handed in for their courses' assignments; `query` is filter, course and cursor. */
export const getSubmissions = (query: string) => get<SubmissionList>(`/studio/submissions${query ? `?${query}` : ''}`);
/** Proctored exams to review (FR-ADV-005). */
export const getExams = (query: string) => get<ExamList>(`/studio/exams?${query}`);
export const getExamDetail = (id: string) => get<ExamDetail>(`/studio/exams/${encodeURIComponent(id)}`);
export const getSubmission = (id: string) => get<SubmissionDetail>(`/studio/submissions/${encodeURIComponent(id)}`);

/** Instructor › Q&A (FR-INS-013): the questions on the instructor's courses, and one of them. */
export const getQaInbox = (query: string) => get<QaInbox>(`/studio/questions${query ? `?${query}` : ''}`);
export const getQaInboxQuestion = (id: string) => get<QaInboxDetail>(`/studio/questions/${encodeURIComponent(id)}`);

/** Admin › Coupons and sales (FR-ADM-007). */
export const getCouponsAndSales = () => get<CouponsAndSales>('/admin/coupons');

/** Instructor › Coupons (FR-INS-011). */
export const getCoupons = () => get<InstructorCoupons>('/studio/coupons');

export const getEarnings = (page?: string) => get<EarningsOverview>(`/instructor/earnings${page ? `?page=${encodeURIComponent(page)}` : ''}`);

/** Admin › Revenue share (FR-PAY-007): the shares, the instructors and the latest sales. */
/** Admin › Subscriptions (FR-PAY-008), and Instructor › Subscriptions and sales (FR-INS-012). */
export const getSubscriptionsBoard = () => get<SubscriptionsBoard>('/admin/subscriptions');
export const getInstructorPrograms = () => get<InstructorPrograms>('/instructor/programs');
export const getRevenueShare = () => get<RevenueShareSettings>('/admin/revenue-share');

/** The prices a paid course can have (FR-INS-010), in paise. */
export const getPriceTiers = () => get<number[]>('/studio/price-tiers');

/** Admin › Site content (FR-ADM-010), and one landing page as visitors would see it, published or not. */
export const getSiteContent = () => get<SiteContent>('/admin/site-content');
export const getLandingPreview = (slug: string) => get<LandingPage>(`/admin/site-content/pages/${encodeURIComponent(slug)}/preview`);

/** Admin › Learning paths (FR-CRT-004), and one path as learners would see it, published or not. */
export const getLearningPathBoard = () => get<LearningPathBoard>('/admin/learning-paths');
export const getLearningPathPreview = (slug: string) => get<LearningPathView>(`/admin/learning-paths/${encodeURIComponent(slug)}/preview`);

/** Admin › Newsletters (FR-NOT-005). */
export const getNewsletterBoard = () => get<NewsletterBoard>('/admin/newsletters');

/** The affiliate program (FR-PAY-011): the signed-in person's part in it, their links, and Admin › Affiliates. */
export const getAffiliateHome = () => get<AffiliateHome>('/affiliate');
export const getAffiliateLink = () => get<AffiliateLinkParts>('/affiliate/link');
export const getAffiliatesBoard = () => get<AffiliatesBoard>('/admin/affiliates');

/** Admin › Price tiers (FR-INS-010). */
export const getPriceTierBoard = () => get<PriceTiersBoard>('/admin/price-tiers');

/** Admin › Regional prices (FR-PAY-013). */
export const getRegionalPrices = () => get<import('@qademy/shared').RegionalPricesBoard>('/admin/regional-prices');

/** Admin › Payouts (FR-INS-020, FR-ADM-006): `query` is status and page. */
export const getPayouts = (query: string) => get<PayoutsBoard>(`/admin/payouts${query ? `?${query}` : ''}`);

/** Admin › Transactions (FR-ADM-006): `query` is the filters and page. */
export const getTransactions = (query: string) => get<TransactionsPage>(`/admin/transactions${query ? `?${query}` : ''}`);

/** Admin › Users (FR-ADM-001): a page of accounts matching the search, and one account. */
export const getAdminUsers = (params: URLSearchParams) => get<AdminUserList>(`/admin/users?${params}`);
export const getAdminUser = (id: string) => get<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);

/** Admin › System (NFR-016): whether every part works, and how fast. */
export const getSystemStatus = () => get<SystemStatus>('/admin/system');

/** Admin › Audit log (FR-ADM-012): a page of entries; `query` is the filters as a query string. */
export const getAudit = (query: string) => get<AuditPage>(`/admin/audit${query ? `?${query}` : ''}`);

/** The signed-in person's standing as an instructor and their masked payout details (FR-INS-001); null when signed out. */
export const getInstructorStatus = () => get<InstructorStatus>('/instructor/status');

/** The instructor's own identity and tax details (FR-ADM-009); null when they couldn't be loaded. */
export const getMyVerification = () => get<{ verification: MyVerification | null }>('/instructor/verification');

/** Admin › Instructor verification (FR-ADM-009): the details of one status, and one instructor's details. */
export const getVerifications = (status: VerificationStatus) =>
  get<{ status: VerificationStatus; items: VerificationSummary[]; waiting: number }>(`/admin/verifications?status=${status}`);
export const getVerification = (userId: string) => get<VerificationDetail>(`/admin/verifications/${encodeURIComponent(userId)}`);
