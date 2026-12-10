import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { SessionUser } from '@qademy/shared';
import type { HttpRequest, SessionService } from './session.service';

/** The signed-in user, or 401. */
export async function requireSignedIn(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await sessions.current(req);
  if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
  return user;
}

/** A signed-in instructor, or 401/403. */
export async function requireTeacher(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canTeach) throw new ForbiddenException({ code: 'NOT_INSTRUCTOR', message: 'Only instructors can build courses.' });
  return user;
}

/** A signed-in admin or content moderator, or 401/403. */
export async function requireReviewer(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canReview) throw new ForbiddenException({ code: 'NOT_REVIEWER', message: 'Only admins and content moderators can review courses.' });
  return user;
}
