'use client';

import { useEffect, type RefObject } from 'react';

/**
 * Draws the diagrams written as code (```mermaid, see diagramHtml in @qademy/shared) in a lesson preview as pictures,
 * the way the course player's js/diagrams.js does. Mermaid is loaded only when a page has a diagram. A diagram with a
 * mistake stays as code, with the mistake under it. Drawn again when `html` or the site's colour theme changes.
 */
export function useDiagrams(box: RefObject<HTMLElement | null>, html: string) {
  useEffect(() => {
    const root = box.current;
    if (!root || !root.querySelector('figure.diagram-mermaid')) return;
    let cancelled = false;
    const draw = async () => {
      const figs = [
        ...root.querySelectorAll<HTMLElement>('figure.diagram-mermaid:not([data-drawn])'),
      ];
      if (!figs.length) return;
      const { default: mermaid } = await import('mermaid');
      if (cancelled) return;
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: dark ? 'dark' : 'default',
        fontFamily: 'inherit',
      });
      for (const fig of figs) {
        if (cancelled || !fig.isConnected) return;
        fig.setAttribute('data-drawn', 'pending');
        try {
          const { svg } = await mermaid.render(
            `qd-preview-diagram-${(seq += 1)}`,
            fig.querySelector('.diagram-src')?.textContent ?? '',
          );
          if (cancelled || !fig.isConnected) return;
          const picture =
            fig.querySelector('.diagram-svg') ??
            fig.insertBefore(document.createElement('div'), fig.firstChild);
          picture.className = 'diagram-svg';
          picture.innerHTML = svg;
          fig.querySelector('.diagram-note')?.remove();
          fig.setAttribute('data-drawn', 'yes');
        } catch (err) {
          fig.setAttribute('data-drawn', 'no');
          const note =
            fig.querySelector('.diagram-note') ?? fig.appendChild(document.createElement('p'));
          note.className = 'diagram-note';
          note.textContent = `This diagram has a mistake (${String((err as Error)?.message ?? err)
            .split('\n')[0]
            .replace(/[\s:]+$/, '')}), so it is shown as code.`;
        }
      }
    };
    // Typing changes the page every keystroke: draw once it settles.
    const timer = setTimeout(() => void draw(), 300);
    // A new colour theme: draw every diagram again in its colours.
    const themes = new MutationObserver(() => {
      root.querySelectorAll('figure.diagram-mermaid[data-drawn]').forEach((f) => {
        f.querySelector('.diagram-svg')?.remove();
        f.removeAttribute('data-drawn');
      });
      void draw();
    });
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      themes.disconnect();
    };
  }, [box, html]);
}

let seq = 0;
