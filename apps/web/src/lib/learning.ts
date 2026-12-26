/** Server-side reads of the learning API for the signed-in learner (the session cookie is passed along). */
import { cache } from 'react';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, type AchievementsView, type LeaderboardView, type MyLearningPaths, type Cart, type CertificateView, type CourseAnnouncements, type NotificationList, type UnreadCount, type Wishlist, type WishlistSlugs, type CourseLearningState, type CourseStudy, type ExamView, type ProjectView, type CourseLiveClasses, type LiveClassView, type CourseReviews, type LearningGoalView, type MyCourse, type OrderSummary, type PaymentsConfig, type Recommendations, type SubscriptionOffer, type GiftView, type SentGift, type BusinessView, type TeamInviteView, type StudyGroupList, type StudyGroupView, type MyStudyGroup } from '@qademy/shared';
import { apiFetch } from './api-server';

async function get<T>(path: string): Promise<T | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await apiFetch(path, token ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` } : {});
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // API down: callers show the guest view
  }
}

/** Enrolment and progress for one course (a guest's view when signed out); null if the course isn't there. */
export const getCourseState = (slug: string) => get<CourseLearningState>(`/learning/courses/${encodeURIComponent(slug)}/state`);

/** What the AI features offer an enrolled learner in the course (FR-ADV-001, FR-ADV-003); null for others or when the API is down. */
export const getCourseStudy = (slug: string) => get<CourseStudy>(`/learning/courses/${encodeURIComponent(slug)}/study`);

/** A proctored exam (FR-ADV-005); 'missing' when there is none on the page or the learner isn't enrolled. */
export const getExam = cache((slug: string, pageId: string) => openLink<ExamView>(`/learning/courses/${encodeURIComponent(slug)}/exams/${encodeURIComponent(pageId)}`));

/** A hands-on lab (FR-ADV-009) of a course the learner is enrolled in. */
export const getLab = cache((slug: string, pageId: string) => openLink<ProjectView>(`/learning/courses/${encodeURIComponent(slug)}/labs/${encodeURIComponent(pageId)}`));

/** The signed-in learner's courses, or null when signed out or the API is down. */
export const getMyCourses = (archived = false) => get<MyCourse[]>(`/learning/my-courses${archived ? '?archived=1' : ''}`);

/** How many courses the learner archived (FR-DSH-005). */
export const getArchivedCount = () => get<{ archivedCount: number }>('/learning/my-courses/archived-count');

/** The gifts the signed-in person bought (FR-PAY-010). */
export const getSentGifts = () => get<SentGift[]>('/gifts');

/** The company the signed-in person manages and the teams they are in (FR-PAY-012). */
export const getBusiness = () => get<BusinessView>('/business');

/** What a gift's link shows; 'missing' when the link doesn't work, 'unavailable' when the API can't say. */
export const getGift = (token: string) => openLink<GiftView>(`/gifts/open/${encodeURIComponent(token)}`);
/** A course's study groups, for those who may see them (FR-COM-004); null for others or when the API is down. */
export const getStudyGroups = (slug: string) => get<StudyGroupList>(`/learning/courses/${encodeURIComponent(slug)}/study-groups`);
export const getMyStudyGroups = () => get<MyStudyGroup[]>('/study-groups');
export const getStudyGroup = cache((id: string) => openLink<StudyGroupView>(`/study-groups/${encodeURIComponent(id)}`));

/** Live classes (FR-ADV-004): a course's, and those coming up for the signed-in learner. */
export const getCourseLiveClasses = cache((slug: string) => openLink<CourseLiveClasses>(`/learning/courses/${encodeURIComponent(slug)}/live-classes`));
export const getMyLiveClasses = () => get<LiveClassView[]>('/learning/live-classes');

/** What an invitation to a team shows (FR-PAY-012). */
export const getTeamInvite = (token: string) => openLink<TeamInviteView>(`/business/join/${encodeURIComponent(token)}`);

async function openLink<T>(path: string): Promise<T | 'missing' | 'unavailable'> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await apiFetch(path, session ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } : {});
    return res.ok ? ((await res.json()) as T) : res.status === 404 || res.status === 403 ? 'missing' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Courses suggested to the signed-in person (FR-DSC-008); null when signed out or the API is down. */
export const getRecommendations = () => get<Recommendations>('/catalog/recommendations');

/** The learner's weekly goal and the days they learned this week (FR-DSH-004). */
export const getLearningGoal = () => get<LearningGoalView>('/learning/goal');

/** The learner's streak, points and badges, and the weekly leaderboard (FR-COM-005). */
export const getAchievements = () => get<AchievementsView>('/learning/achievements');
export const getLeaderboard = () => get<LeaderboardView>('/learning/leaderboard');

/** The learner's certificates for learning paths, and the paths they have begun (FR-CRT-004). */
export const getMyPaths = () => get<MyLearningPaths>('/learning-paths/mine');

/** A certificate as the signed-in person sees it: its owner also gets the LinkedIn links (FR-CRT-003). */
export const getCertificateForViewer = (code: string) => get<CertificateView>(`/certificates/${encodeURIComponent(code)}`);

/** The subscription offer, with the signed-in person's own subscription (FR-PAY-008). */
export const getSubscriptionOffer = () => get<SubscriptionOffer>('/subscription');

/** Which checkout the site uses (Razorpay, the local sandbox, or none); null when the API is down. */
export const getPaymentsConfig = () => get<PaymentsConfig>('/payments/config');

/** The signed-in learner's cart (the header and the page share one read), or null when signed out or the API is down. */
export const getCart = cache(async () => ((await cookies()).get(SESSION_COOKIE) ? get<Cart>('/cart') : null));

/** How many of the signed-in person's notifications are unread, for the bell in the header (FR-NOT-003); null when signed out. */
/** FR-DSC-006: the slugs on the signed-in person's wishlist (null when signed out), and the wishlist with its cards. */
export const getWishlistSlugs = cache(async () => ((await cookies()).get(SESSION_COOKIE) ? get<WishlistSlugs>('/wishlist/slugs') : null));
export const getWishlist = () => get<Wishlist>('/wishlist');

export const getUnreadCount = cache(async () => ((await cookies()).get(SESSION_COOKIE) ? get<UnreadCount>('/notifications/unread-count') : null));

/** The signed-in person's notifications, newest first (FR-NOT-003); null when signed out or the API is down. */
export const getNotifications = (unreadOnly = false) => get<NotificationList>(`/notifications${unreadOnly ? '?unread=1' : ''}`);

/** The signed-in learner's orders, newest first, or null when signed out or the API is down. */
export const getOrders = () => get<OrderSummary[]>('/payments/orders');

/** A course's rating and first page of reviews, with the signed-in learner's own review (FR-COM-002); null if unavailable. */
/** What the instructor announced to the course's learners (FR-COM-003); null for those not enrolled. */
export const getCourseAnnouncements = (slug: string) => get<CourseAnnouncements>(`/learning/courses/${encodeURIComponent(slug)}/announcements`);
export const getCourseReviews = (slug: string) => get<CourseReviews>(`/catalog/courses/${encodeURIComponent(slug)}/reviews`);
