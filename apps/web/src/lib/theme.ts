/**
 * Light and dark themes (FR-LRN-013). The visitor's choice is kept in a cookie, `qademy-theme` (light or dark; none
 * means follow the system setting), which the inline script below reads before the first paint, so pages never flash
 * the wrong theme. The course player, served from the site's own address, reads the same cookie.
 */
export const THEME_COOKIE = 'qademy-theme';
export type ThemeChoice = 'system' | 'light' | 'dark';

/** The event the page's window gets after the theme changes (a choice, or the system setting); the course player listens. */
export const THEME_EVENT = 'qademy-theme';

/** Set <html data-theme> from the cookie or the system setting, and follow system changes while there is no choice. */
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,q=window.matchMedia('(prefers-color-scheme: dark)');
function chosen(){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/);return m?m[1]:null}
function apply(){d.setAttribute('data-theme',chosen()||(q.matches?'dark':'light'))}
apply();q.addEventListener('change',function(){if(!chosen()){apply();window.dispatchEvent(new Event('qademy-theme'))}});window.__qademyTheme=apply}catch(e){}})()`.replace(/\n/g, '');

/** The visitor's saved choice, in the browser. */
export function readThemeChoice(): ThemeChoice {
  const m = new RegExp(`(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)`).exec(document.cookie);
  return (m?.[1] as ThemeChoice | undefined) ?? 'system';
}

/** Save a choice (a year; "system" forgets it) and apply it at once. */
export function saveThemeChoice(choice: ThemeChoice) {
  document.cookie =
    choice === 'system'
      ? `${THEME_COOKIE}=; path=/; max-age=0; SameSite=Lax`
      : `${THEME_COOKIE}=${choice}; path=/; max-age=31536000; SameSite=Lax`;
  const apply = (window as { __qademyTheme?: () => void }).__qademyTheme;
  if (apply) apply();
  else document.documentElement.setAttribute('data-theme', choice === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : choice);
  // A theme chosen for the site now applies in the course player too, replacing one picked earlier in the player's own
  // menu (the player keeps that in this origin's localStorage, as JSON under qademy:theme).
  try {
    localStorage.removeItem('qademy:theme');
    localStorage.removeItem('qademy:site-theme');
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}
