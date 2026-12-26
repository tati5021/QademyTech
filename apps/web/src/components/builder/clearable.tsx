'use client';

import { useCallback, useRef, type ComponentProps, type Ref } from 'react';
import { useT } from '@/components/language';

/**
 * Text boxes with an × button that empties them, used throughout the course builder and course review.
 * They take the same props as <input> and <textarea>. The × clears the box as if the user had deleted the text, so the
 * box's own onChange runs (and autosave, the preview and the checks all see the change). It shows only when the box
 * has text and can be edited. A textarea with several lines asks first, since that can't be undone with one key.
 */

const xButton =
  'absolute grid size-6 place-items-center rounded-full text-[15px] leading-none text-text-secondary transition-colors hover:bg-bg-muted hover:text-text focus-visible:bg-bg-muted';

function clear(el: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!el) return;
  // Set the value the way the browser does when typing, so React's onChange fires with a real event.
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, '');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.focus();
}

function useMergedRef<T>(outer: Ref<T> | undefined) {
  const inner = useRef<T | null>(null);
  const set = useCallback(
    (node: T | null) => {
      inner.current = node;
      if (typeof outer === 'function') outer(node);
      else if (outer) (outer as { current: T | null }).current = node;
    },
    [outer],
  );
  return [inner, set] as const;
}

const hasText = (v: unknown) => (typeof v === 'string' ? v.length > 0 : typeof v === 'number');

export function TextField({ wrapperClassName = '', className = '', ref, ...props }: ComponentProps<'input'> & { wrapperClassName?: string }) {
  const t = useT();
  const [inner, setRef] = useMergedRef<HTMLInputElement>(ref);
  const show = hasText(props.value) && !props.disabled && !props.readOnly;
  return (
    <div className={`relative ${wrapperClassName}`}>
      <input ref={setRef} {...props} className={`${className} ${show ? '!pr-8' : ''}`} />
      {show && (
        <button type="button" tabIndex={-1} aria-label={t('Clear')} title={t('Clear')} onClick={() => clear(inner.current)} className={`${xButton} top-1/2 right-1.5 -translate-y-1/2`}>
          ×
        </button>
      )}
    </div>
  );
}

export function TextArea({ wrapperClassName = '', className = '', ref, ...props }: ComponentProps<'textarea'> & { wrapperClassName?: string }) {
  const t = useT();
  const [inner, setRef] = useMergedRef<HTMLTextAreaElement>(ref);
  const show = hasText(props.value) && !props.disabled && !props.readOnly;
  const onClear = () => {
    const text = String(props.value ?? '');
    if (text.includes('\n') && !window.confirm(t('Clear all the text in this box?'))) return;
    clear(inner.current);
  };
  return (
    <div className={`relative ${wrapperClassName}`}>
      <textarea ref={setRef} {...props} className={`${className} ${show ? '!pr-12' : ''}`} />
      {/* Kept clear of the text box's scroll bar, which runs down its right edge. */}
      {show && (
        <button type="button" tabIndex={-1} aria-label={t('Clear')} title={t('Clear')} onClick={onClear} className={`${xButton} top-1.5 right-5 bg-bg/80`}>
          ×
        </button>
      )}
    </div>
  );
}
