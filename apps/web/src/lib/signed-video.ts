import type { SignedVideo } from '@qademy/shared';
import { apiSend } from './api';

/** Ask for a new address this long before the old one ends. */
const EARLY_MS = 60_000;

/**
 * The signed address of an uploaded video (NFR-002), from the API at `path`, which checks that this person may watch it.
 * Call the result for every request: it gives the address it has while that works, and otherwise asks for a new one.
 */
export function signedVideoSource(path: string): () => Promise<string> {
  let has: { url: string; until: number } | null = null;
  let asking: Promise<string> | null = null;
  return () => {
    if (has && Date.now() < has.until) return Promise.resolve(has.url);
    return (asking ??= apiSend<SignedVideo>('GET', path)
      .then((a) => {
        has = { url: a.url, until: Date.now() + a.expiresInSeconds * 1000 - EARLY_MS };
        return a.url;
      })
      .finally(() => {
        asking = null;
      }));
  };
}
