'use client';

import { useRef, useState } from 'react';
import { messageOf, studioRequest } from '@/lib/studio-client';

/** A list staff edit one item at a time. Each save replies with the whole board as it is now, so the screen never drifts. */
export function useBoard<B>(initial: B, address: string) {
  const [board, setBoard] = useState(initial);
  /** The item being edited, 'new' for one being added. */
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);
  const send = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      setBoard(await studioRequest<B>(method, `${address}${path}`, body));
      setNotice({ text: done });
      if (method !== 'DELETE') setOpen(null);
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };
  const show = (id: string | null) => {
    setNotice(null);
    setOpen(id);
  };
  return { board, open, show, send, notice, fail: (text: string) => setNotice({ text, error: true }) };
}
