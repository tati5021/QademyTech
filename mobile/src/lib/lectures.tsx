import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { AppCourse, AppOfflinePage, AppPage, AppVideoFile } from '@shared/app';
import { ApiError, noConnection } from './api';
import { downloadVideo, freeBytes, readIndex, removeAllFiles, removeCourseFiles, removePageFiles, writeIndex, writePage } from './files';
import { addPage, checked, finish, keptPage, NOTHING_KEPT, readKept, removeCourse, removePage, reported, type Kept } from './kept';
import { useSession } from './session';
import { API } from './site';

/** Room left on the phone after a download, so the phone itself keeps working. */
const SPARE_BYTES = 200 * 1_048_576;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export type Download = { state: 'waiting' } | { state: 'preparing' } | { state: 'running'; part: number } | { state: 'failed'; reason: string };
interface Wanted {
  course: { slug: string; title: string };
  lesson: string;
  page: AppPage;
}
interface Running {
  key: string;
  cancelled: boolean;
  stop?: () => void;
}
interface Lectures {
  ready: boolean;
  kept: Kept;
  downloads: Readonly<Record<string, Download>>;
  keep: (wanted: Wanted[]) => void;
  cancel: (slug: string, pageId: string) => void;
  remove: (slug: string, pageId: string) => void;
  removeCourse: (slug: string) => void;
  complete: (slug: string, pageId: string) => void;
  /** A course as Qademy has it now; also opens its kept lectures for another 30 days, or removes them when it is no longer the learner's. */
  course: (slug: string) => Promise<AppCourse>;
}
const Context = createContext<Lectures | null>(null);
export const downloadKey = (slug: string, pageId: string) => `${slug}/${pageId}`;

/** The lectures kept on this phone, and the ones being downloaded, one after another (FR-LRN-012). */
export function LecturesProvider({ children }: { children: ReactNode }) {
  const { user, call } = useSession();
  const userId = user?.id ?? null;
  const [kept, setKept] = useState<Kept>(NOTHING_KEPT);
  const [downloads, setDownloads] = useState<Record<string, Download>>({});
  const keptNow = useRef(kept);
  const queue = useRef<Wanted[]>([]);
  const running = useRef<Running | null>(null);
  const callNow = useRef(call);
  useEffect(() => {
    callNow.current = call;
  }, [call]);

  const change = useCallback((next: Kept) => {
    if (next === keptNow.current) return;
    keptNow.current = next;
    writeIndex(JSON.stringify(next));
    setKept(next);
  }, []);
  const show = useCallback((key: string, d: Download | null) => {
    setDownloads((all) => {
      const { [key]: _, ...rest } = all;
      return d ? { ...rest, [key]: d } : rest;
    });
  }, []);
  const stopAll = useCallback(() => {
    queue.current = [];
    if (running.current) {
      running.current.cancelled = true;
      running.current.stop?.();
    }
    setDownloads({});
  }, []);

  useEffect(() => {
    let current = true;
    if (!userId) {
      stopAll();
      keptNow.current = NOTHING_KEPT;
      setKept(NOTHING_KEPT);
      return;
    }
    void readIndex().then((text) => {
      if (!current) return;
      const mine = readKept(text, userId);
      // Someone else's lectures from before: theirs to download again, on their phone.
      if (text && !mine.courses.length && !mine.finished.length) removeAllFiles();
      keptNow.current = mine;
      setKept(mine);
    });
    return () => {
      current = false;
    };
  }, [userId, stopAll]);

  const course = useCallback(
    async (slug: string) => {
      try {
        const answer = await callNow.current<AppCourse>('GET', `/app/courses/${encodeURIComponent(slug)}`);
        const done = new Set(answer.modules.flatMap((m) => m.lessons.flatMap((l) => l.pages.filter((p) => p.completed).map((p) => p.id))));
        if (keptNow.current.courses.some((c) => c.slug === slug)) change(checked(keptNow.current, slug, done, Date.now()));
        return answer;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NOT_ENROLLED' || err.status === 404) && keptNow.current.courses.some((c) => c.slug === slug)) {
          change(removeCourse(keptNow.current, slug));
          removeCourseFiles(slug);
        }
        throw err;
      }
    },
    [change],
  );

  /** Report what was finished without a connection, then ask about every course kept. */
  const syncing = useRef(false);
  const sync = useCallback(async () => {
    if (syncing.current || !keptNow.current.userId) return;
    syncing.current = true;
    try {
      for (const { slug, pageId } of keptNow.current.finished) {
        try {
          await callNow.current('POST', `/learning/player/${encodeURIComponent(slug)}/progress`, { pageId, complete: true });
        } catch (err) {
          // Refused for good (the page is gone, or the course is not theirs any more); otherwise later.
          if (!(err instanceof ApiError) || ![400, 403, 404].includes(err.status)) return;
        }
        change(reported(keptNow.current, slug, pageId));
      }
      for (const { slug } of keptNow.current.courses) {
        try {
          await course(slug);
        } catch (err) {
          if (noConnection(err) || (err instanceof ApiError && err.status === 401)) return;
        }
      }
    } finally {
      syncing.current = false;
    }
  }, [change, course]);
  const loaded = kept.userId !== null;
  useEffect(() => {
    if (!loaded) return;
    void sync();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void sync());
    return () => sub.remove();
  }, [loaded, sync]);

  const work = useCallback(async () => {
    if (running.current) return;
    for (let next = queue.current.shift(); next; next = queue.current.shift()) {
      const { course: from, lesson, page } = next;
      const key = downloadKey(from.slug, page.id);
      const mine: Running = { key, cancelled: false };
      running.current = mine;
      const at = `/app/courses/${encodeURIComponent(from.slug)}/pages/${encodeURIComponent(page.id)}`;
      try {
        show(key, { state: 'preparing' });
        const text = await callNow.current<AppOfflinePage>('GET', at);
        let bytes = 0;
        if (page.video === 'offline') {
          let video = await callNow.current<AppVideoFile>('GET', `${at}/video`);
          // The first person to keep a lecture waits while its file is made: seconds, or minutes for a very long one.
          for (let tries = 0; video.status === 'preparing' && !mine.cancelled; tries++) {
            if (tries > 200) throw new Error('This lecture is still being prepared. Try again in a few minutes.');
            await sleep(3000);
            video = await callNow.current<AppVideoFile>('GET', `${at}/video`);
          }
          if (mine.cancelled) continue;
          if (video.status !== 'ready') throw new Error('This lecture can’t be downloaded right now. Please try again later.');
          if (freeBytes() < video.bytes + SPARE_BYTES) throw new Error('There isn’t enough free space on this phone.');
          bytes = video.bytes;
          let shown = 0;
          show(key, { state: 'running', part: 0 });
          await downloadVideo(from.slug, page.id, `${API.replace(/\/api$/, '')}/api${video.url}`, bytes, (part) => {
            if (part - shown < 0.01 || mine.cancelled) return;
            shown = part;
            show(key, { state: 'running', part });
          }, (stop) => (mine.stop = stop)).catch(() => {
            throw new Error('The download stopped. Check your connection and try again.');
          });
        }
        if (mine.cancelled) continue;
        writePage(from.slug, page.id, JSON.stringify(text));
        change(addPage(keptNow.current, from, { id: page.id, title: page.title, lesson, seconds: page.seconds, video: page.video === 'offline', bytes: bytes + text.html.length, completed: page.completed }, Date.now()));
        show(key, null);
      } catch (err) {
        if (!mine.cancelled) show(key, { state: 'failed', reason: err instanceof Error ? err.message : 'Something went wrong. Please try again.' });
      } finally {
        if (mine.cancelled && keptNow.current.userId) removePageFiles(from.slug, page.id);
        running.current = null;
      }
    }
  }, [change, show]);

  const value = useMemo<Lectures>(
    () => ({
      ready: loaded,
      kept,
      downloads,
      course,
      keep: (wanted) => {
        for (const w of wanted) {
          const key = downloadKey(w.course.slug, w.page.id);
          if (!w.page.offline || keptPage(keptNow.current, w.course.slug, w.page.id) || (running.current?.key === key && !running.current.cancelled) || queue.current.some((q) => downloadKey(q.course.slug, q.page.id) === key)) continue;
          queue.current.push(w);
          show(key, { state: 'waiting' });
        }
        void work();
      },
      cancel: (slug, pageId) => {
        const key = downloadKey(slug, pageId);
        queue.current = queue.current.filter((q) => downloadKey(q.course.slug, q.page.id) !== key);
        if (running.current?.key === key) {
          running.current.cancelled = true;
          running.current.stop?.();
        }
        show(key, null);
      },
      remove: (slug, pageId) => {
        change(removePage(keptNow.current, slug, pageId));
        removePageFiles(slug, pageId);
      },
      removeCourse: (slug) => {
        change(removeCourse(keptNow.current, slug));
        removeCourseFiles(slug);
      },
      complete: (slug, pageId) => {
        change(finish(keptNow.current, slug, pageId));
        void sync();
      },
    }),
    [loaded, kept, downloads, course, show, work, change, sync],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useLectures = () => useContext(Context)!;
