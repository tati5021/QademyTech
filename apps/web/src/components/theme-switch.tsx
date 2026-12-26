'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { readThemeChoice, saveThemeChoice, THEME_EVENT, type ThemeChoice } from '@/lib/theme';
import { headerIconItem } from './header-styles';
import { useT } from './language';
import { MonitorIcon, MoonIcon, SunIcon } from './icons';

const CHOICES: { value: ThemeChoice; label: string; Icon: typeof SunIcon }[] = [
  { value: 'system', label: 'System', Icon: MonitorIcon },
  { value: 'light', label: 'Light', Icon: SunIcon },
  { value: 'dark', label: 'Dark', Icon: MoonIcon },
];

/**
 * The theme menu (FR-LRN-013): System, Light or Dark. A menu button: Enter, Space or Down opens it on the current
 * choice, arrows, Home and End move, Enter or Space chooses, Escape or Tab closes and focus returns to the button.
 */
export function ThemeSwitch({ className = '', variant = 'header' }: { className?: string; variant?: 'header' | 'footer' }) {
  const t = useT();
  const footer = variant === 'footer';
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ThemeChoice>('system');
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  // The cookie is only readable in the browser; until then the icon follows the theme through CSS. A choice made
  // elsewhere on the page (the course player's own menu) is picked up from the theme event.
  useEffect(() => {
    const sync = () => setChoice(readThemeChoice());
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
  useEffect(() => {
    if (!open) return;
    const list = items();
    (list.find((b) => b.dataset.value === choice) ?? list[0])?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
    // Focus moves only when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = (value: ThemeChoice) => {
    saveThemeChoice(value);
    setChoice(value);
    setOpen(false);
    button.current?.focus();
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  };

  const current = CHOICES.find((c) => c.value === choice)!;
  return (
    <div className={`relative ${className}`}>
      <button
        ref={button}
        type="button"
        className={
          footer
            ? 'inline-flex h-10 items-center gap-2 rounded-md border border-gray-300 px-3 text-body-sm text-white hover:bg-gray-700 data-[open=true]:bg-gray-700'
            : headerIconItem
        }
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={footer ? undefined : t('Theme: {name}', { name: t(current.label) })}
        data-open={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <SunIcon size={footer ? 18 : 20} className="dark:hidden" />
        <MoonIcon size={footer ? 18 : 20} className="hidden dark:block" />
        {footer && <span>{t('Theme: {name}', { name: t(current.label) })}</span>}
      </button>
      {open && (
        <div
          ref={menu}
          id={`${id}-menu`}
          role="menu"
          aria-label={t('Theme')}
          onKeyDown={onMenuKey}
          className={`absolute right-0 z-50 w-44 ${footer ? 'bottom-full mb-2' : 'top-full mt-2'} rounded-lg border border-border bg-bg p-1 shadow-lg`}
        >
          {CHOICES.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={choice === value}
              data-value={value}
              tabIndex={-1}
              onClick={() => choose(value)}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-body-sm text-text hover:bg-bg-muted focus-visible:bg-bg-muted aria-checked:font-semibold"
            >
              <Icon size={18} />
              <span className="flex-1">{t(label)}</span>
              {choice === value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
