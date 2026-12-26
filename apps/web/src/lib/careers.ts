/** Server-side reads of skill tests (FR-ADV-006) and career tracks (FR-ADV-007), for the signed-in person if there is one. */
import { cookies } from 'next/headers';
import { SESSION_COOKIE, type CareerTrackBoard, type CareerTrackSummary, type CareerTrackView, type SkillTestBoard, type SkillTestSummary, type SkillTestView } from '@qademy/shared';
import { apiFetch } from './api-server';

type Found<T> = T | 'missing' | 'unavailable';
async function read<T extends object>(path: string): Promise<Found<T>> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await apiFetch(path, token ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` } : {});
    return res.ok ? ((await res.json()) as T) : res.status < 500 ? 'missing' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
const orNull = async <T extends object>(path: string) => {
  const found = await read<T>(path);
  return typeof found === 'string' ? null : found;
};

export const getSkillTests = () => orNull<SkillTestSummary[]>('/skill-tests');
export const getSkillTest = (slug: string) => read<SkillTestView>(`/skill-tests/${encodeURIComponent(slug)}`);
export const getMySkillTests = () => orNull<SkillTestSummary[]>('/skill-tests/mine');
export const getSkillTestBoard = () => orNull<SkillTestBoard>('/admin/skill-tests');
export const getSkillTestPreview = (slug: string) => orNull<SkillTestView>(`/admin/skill-tests/${encodeURIComponent(slug)}/preview`);

export const getCareerTracks = () => orNull<CareerTrackSummary[]>('/career-tracks');
export const getCareerTrack = (slug: string) => read<CareerTrackView>(`/career-tracks/${encodeURIComponent(slug)}`);
export const getMyCareerTracks = () => orNull<CareerTrackSummary[]>('/career-tracks/mine');
export const getCareerTrackBoard = () => orNull<CareerTrackBoard>('/admin/career-tracks');
export const getCareerTrackPreview = (slug: string) => orNull<CareerTrackView>(`/admin/career-tracks/${encodeURIComponent(slug)}/preview`);
