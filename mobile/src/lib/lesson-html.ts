import type { Colors } from './theme';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A lesson's text as a page of its own. Nothing in it runs, and only pictures may come from elsewhere. */
export const lessonHtml = (title: string, html: string, c: Colors, dark: boolean): string => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:"><title>${escape(title)}</title>
<style>:root{color-scheme:${dark ? 'dark' : 'light'}}body{margin:0;padding:16px;font:17px/1.6 system-ui,sans-serif;color:${c.text};background:${c.bg};overflow-wrap:break-word}
h1,h2,h3{line-height:1.3}a{color:${c.primary}}img{max-width:100%;height:auto}pre{overflow-x:auto;padding:12px;border-radius:8px;background:${c.muted};font-size:15px;line-height:1.5}code{font-family:ui-monospace,Menlo,monospace}
table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid ${c.border};padding:6px 10px;text-align:left}blockquote{margin:0;padding-left:16px;border-left:4px solid ${c.primary}}button{display:none}</style></head><body><h1>${escape(title)}</h1>${html}</body></html>`;
