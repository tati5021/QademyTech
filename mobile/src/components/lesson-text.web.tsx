import { createElement } from 'react';
import { lessonHtml } from '@/lib/lesson-html';
import { useColors, useDark } from '@/lib/theme';

/** The app in a browser, while developing only: see lib/files.web.ts. */
export function LessonText({ title, html }: { title: string; html: string }) {
  return createElement('iframe', { title, sandbox: '', srcDoc: lessonHtml(title, html, useColors(), useDark()), style: { flex: 1, border: 0 } });
}
