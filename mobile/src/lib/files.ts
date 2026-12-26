import { Directory, File, Paths, type DownloadTask } from 'expo-file-system';

/**
 * The files of kept lectures, in the app's own folder: other apps can't open them. index.json lists them (kept.ts);
 * each page has <page>.json (its text and subtitles) and, with a video, <page>.mp4.
 */
const root = () => new Directory(Paths.document, 'lectures');
const courseDir = (slug: string) => new Directory(root(), slug);
const make = (dir: Directory) => dir.create({ intermediates: true, idempotent: true });
const drop = (item: File | Directory) => {
  if (item.exists) item.delete();
};

export async function readIndex(): Promise<string | null> {
  const file = new File(root(), 'index.json');
  return file.exists ? file.text() : null;
}
export function writeIndex(text: string): void {
  make(root());
  // Beside it first: a phone that dies half-way keeps the old list.
  const next = new File(root(), 'index.new.json');
  next.create({ overwrite: true });
  next.writeSync(text);
  next.moveSync(new File(root(), 'index.json'), { overwrite: true });
}

export async function readPage(slug: string, pageId: string): Promise<string | null> {
  const file = new File(courseDir(slug), `${pageId}.json`);
  return file.exists ? file.text() : null;
}
export function writePage(slug: string, pageId: string, text: string): void {
  make(courseDir(slug));
  const file = new File(courseDir(slug), `${pageId}.json`);
  file.create({ overwrite: true });
  file.writeSync(text);
}
export function videoUri(slug: string, pageId: string): string | null {
  const file = new File(courseDir(slug), `${pageId}.mp4`);
  return file.exists ? file.uri : null;
}

export const freeBytes = (): number => Paths.availableDiskSpace;

/** Download a video; `start` gives the task's cancel. The file gets its name only when it is whole. */
export async function downloadVideo(slug: string, pageId: string, url: string, bytes: number, onProgress: (part: number) => void, start: (cancel: () => void) => void): Promise<void> {
  make(courseDir(slug));
  const part = new File(courseDir(slug), `${pageId}.part`);
  drop(part);
  const task: DownloadTask = File.createDownloadTask(url, part, { onProgress: ({ bytesWritten }) => onProgress(Math.min(1, bytesWritten / bytes)) });
  start(() => task.cancel());
  try {
    await task.downloadAsync();
    if (!part.exists || part.size !== bytes) throw new Error('The download is not whole');
    part.moveSync(new File(courseDir(slug), `${pageId}.mp4`), { overwrite: true });
  } finally {
    drop(new File(courseDir(slug), `${pageId}.part`));
  }
}

export function removePageFiles(slug: string, pageId: string): void {
  for (const ext of ['json', 'mp4', 'part']) drop(new File(courseDir(slug), `${pageId}.${ext}`));
}
export const removeCourseFiles = (slug: string) => drop(courseDir(slug));
export const removeAllFiles = () => drop(root());
