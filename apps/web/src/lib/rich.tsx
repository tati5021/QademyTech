import { Fragment, type ReactNode } from 'react';
import type { Translate } from '@qademy/shared';

/**
 * A translated sentence with links or bold words in it (FR-ADV-008): each {name} becomes that part, wherever the language puts it.
 * rich(t, 'New here? {link}.', { link: <Link href="/signup">{t('Create an account')}</Link> })
 */
export const rich = (t: Translate, text: string, parts: Record<string, ReactNode>): ReactNode =>
  t(text)
    .split(/\{(\w+)\}/)
    .map((piece, i) => <Fragment key={i}>{i % 2 ? (Object.hasOwn(parts, piece) ? parts[piece] : `{${piece}}`) : piece}</Fragment>);
