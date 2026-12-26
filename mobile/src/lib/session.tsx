import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SessionUser } from '@shared/auth';
import { ApiError, noConnection, request } from './api';
import { removeAllFiles } from './files';
import { readSecret, writeSecret } from './secrets';
import { SITE } from './site';

const TOKEN = 'qademy.session';
const USER = 'qademy.user';
type User = Pick<SessionUser, 'id' | 'name' | 'email'>;

interface Session {
  /** undefined while the phone looks it up; null signed out. */
  user: User | null | undefined;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  /** A request as this person. A session that ended signs the app out. */
  call: <T>(method: string, path: string, body?: unknown) => Promise<T>;
}
const Context = createContext<Session | null>(null);

const urlSafe = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** 64 random hexadecimal digits. */
const secret = () => Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Signing in happens on the site, in the phone's browser, so every way to log in works and the app never sees a password.
 * The site hands back a code that is worth something only together with a secret that never left the app (PKCE).
 */
async function signInOnSite(): Promise<{ token: string; user: User } | null> {
  const verifier = secret();
  const state = secret();
  const challenge = urlSafe(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const back = Linking.createURL('signed-in');
  const result = await WebBrowser.openAuthSessionAsync(`${SITE}/app/sign-in?${new URLSearchParams({ challenge, state, back })}`, back);
  if (result.type !== 'success') return null; // closed by the person
  const params = new URLSearchParams(result.url.split('?')[1]?.split('#')[0] ?? '');
  if (params.get('state') !== state) throw new ApiError(400, 'STATE', 'This sign-in has expired. Sign in again from the app.');
  return request(null, 'POST', '/app/token', { code: params.get('code'), verifier });
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ token: string | null; user: User | null } | undefined>();

  /** A session that ended keeps the lectures on the phone: the same person finds them after signing in again (kept.ts). */
  const forget = useCallback(async () => {
    await Promise.all([writeSecret(TOKEN, null), writeSecret(USER, null)]);
    setState({ token: null, user: null });
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [token, stored] = await Promise.all([readSecret(TOKEN), readSecret(USER)]);
        const user = stored ? (JSON.parse(stored) as User) : null;
        // Straight to the lectures, connection or not; whether the session still holds is asked in the background.
        setState(token && user ? { token, user } : { token: null, user: null });
        if (!token || !user) return;
        const me = await request<{ user: SessionUser | null }>(token, 'GET', '/auth/me');
        if (!me.user) await forget();
      } catch (err) {
        if (!noConnection(err)) setState((s) => s ?? { token: null, user: null });
      }
    })();
  }, [forget]);

  const token = state?.token ?? null;
  const call = useCallback(
    async <T,>(method: string, path: string, body?: unknown): Promise<T> => {
      try {
        return await request<T>(token, method, path, body);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401 && token) await forget();
        throw err;
      }
    },
    [token, forget],
  );

  const value = useMemo<Session>(
    () => ({
      user: state && state.user,
      call,
      signIn: async () => {
        const got = await signInOnSite();
        if (!got) return;
        const user = { id: got.user.id, name: got.user.name, email: got.user.email };
        await Promise.all([writeSecret(TOKEN, got.token), writeSecret(USER, JSON.stringify(user))]);
        setState({ token: got.token, user });
      },
      signOut: async () => {
        // Ends the push notifications too. Without a connection the phone still forgets everything.
        await request(token, 'POST', '/auth/logout').catch(() => {});
        removeAllFiles();
        await forget();
      },
    }),
    [state, call, token, forget],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useSession = () => useContext(Context)!;
