'use client';

import { useState } from 'react';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
  type NotificationSettings as Settings,
  type NotificationTopicKey,
} from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { StatusNote } from '../auth/form-parts';
import { useT } from '@/components/language';

/**
 * Which optional notifications the person gets, on each channel (FR-NOT-007). Each box saves as soon as it changes;
 * if saving fails it goes back to what it was.
 */
export function NotificationSettings({ settings }: { settings: Settings }) {
  const tx = useT();
  const [topics, setTopics] = useState(settings.topics);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const toggle = async (key: NotificationTopicKey, channel: NotificationChannel, on: boolean) => {
    const before = topics;
    setTopics((ts) =>
      ts.map((t) => (t.key === key ? { ...t, channels: { ...t.channels, [channel]: on } } : t)),
    );
    setBusy(`${key}.${channel}`);
    setStatus(null);
    try {
      const saved = await apiSend<Settings>('PATCH', '/account/notifications', {
        topics: { [key]: { [channel]: on } },
      });
      setTopics(saved.topics);
      const t = saved.topics.find((x) => x.key === key)!;
      setStatus({
        tone: 'success',
        text: channel === 'email'
          ? tx(on ? 'Saved. “{name}” now comes by email.' : 'Saved. “{name}” no longer comes by email.', { name: tx(t.label) })
          : channel === 'push'
            ? tx(on ? 'Saved. “{name}” now comes to the phone app.' : 'Saved. “{name}” no longer comes to the phone app.', { name: tx(t.label) })
            : tx(on ? 'Saved. “{name}” now comes on Qademy.' : 'Saved. “{name}” no longer comes on Qademy.', { name: tx(t.label) }),
      });
    } catch (err) {
      setTopics(before);
      setStatus({
        tone: 'error',
        text:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : tx('Your choice was not saved. Please try again.'),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="relative overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-body">
          <caption className="sr-only">
            {tx('Notifications you can choose, and the channels they come on')}
          </caption>
          <thead className="bg-bg-subtle text-body-sm text-text-secondary">
            <tr>
              <th scope="col" className="px-2 py-3 font-semibold sm:px-4">
                {tx('Notification')}
              </th>
              {NOTIFICATION_CHANNELS.map((c) => (
                <th key={c.key} scope="col" className="px-1 py-3 text-center text-caption font-semibold sm:w-28 sm:px-4 sm:text-body-sm">
                  {tx(c.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {topics.map((t) => (
              <tr key={t.key} className="border-t border-border align-top" data-topic={t.key}>
                <th scope="row" className="px-2 py-3 font-normal sm:px-4">
                  <span className="block font-semibold text-text">{tx(t.label)}</span>
                  <span className="block text-body-sm text-text-secondary">{tx(t.description)}</span>
                </th>
                {NOTIFICATION_CHANNELS.map((c) => {
                  const on = t.channels[c.key];
                  return (
                    <td key={c.key} className="px-1 py-3 text-center sm:px-4">
                      {on === undefined ? (
                        <span
                          className="text-body-sm text-text-secondary"
                          title={tx(c.key === 'email' ? '“{name}” isn’t sent by email' : c.key === 'push' ? '“{name}” isn’t sent to the phone app' : '“{name}” isn’t sent on Qademy', { name: tx(t.label) })}
                        >
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">{tx('Not sent this way')}</span>
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          className="h-5 w-5 cursor-pointer accent-primary disabled:cursor-wait"
                          aria-label={`${tx(t.label)}: ${tx(c.label)}`}
                          checked={on}
                          disabled={busy !== null}
                          onChange={(e) => toggle(t.key, c.key, e.target.checked)}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div aria-live="polite">
        {status?.tone === 'success' && <StatusNote tone="success">{status.text}</StatusNote>}
        {status?.tone === 'error' && (
          <p
            role="alert"
            className="rounded-md border border-danger-600/30 bg-danger-50 px-3 py-2 text-body-sm text-text"
          >
            {status.text}
          </p>
        )}
      </div>
      <div>
        <p className="text-body-sm font-semibold text-text">{tx('Always sent')}</p>
        <ul className="mt-1 list-disc pl-5 text-body-sm text-text-secondary">
          {settings.always.map((a) => (
            <li key={a}>{tx(a)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
