/** The app in a browser, to look at its screens while developing: kept lectures live in memory. Not a product. */
let index: string | null = null;
const pages = new Map<string, string>();
const videos = new Map<string, string>();
const at = (slug: string, id: string) => `${slug}/${id}`;

export const readIndex = async () => index;
export const writeIndex = (text: string) => void (index = text);
export const readPage = async (slug: string, id: string) => pages.get(at(slug, id)) ?? null;
export const writePage = (slug: string, id: string, text: string) => void pages.set(at(slug, id), text);
export const videoUri = (slug: string, id: string) => videos.get(at(slug, id)) ?? null;
export const freeBytes = () => Number.MAX_SAFE_INTEGER;
export async function downloadVideo(slug: string, id: string, url: string, bytes: number, onProgress: (part: number) => void, start: (cancel: () => void) => void) {
  const stop = new AbortController();
  start(() => stop.abort());
  const blob = await (await fetch(url, { signal: stop.signal })).blob();
  if (blob.size !== bytes) throw new Error('The download is not whole');
  onProgress(1);
  videos.set(at(slug, id), URL.createObjectURL(blob));
}
export const removePageFiles = (slug: string, id: string) => void (pages.delete(at(slug, id)), videos.delete(at(slug, id)));
export const removeCourseFiles = (slug: string) => [...pages.keys()].filter((k) => k.startsWith(`${slug}/`)).forEach((k) => (pages.delete(k), videos.delete(k)));
export const removeAllFiles = () => (pages.clear(), videos.clear(), void (index = null));
