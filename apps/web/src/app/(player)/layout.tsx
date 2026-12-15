import { TimeZoneProvider } from '@/components/time-zone';
import { getTimeZone } from '@/lib/session';

/** Full-window layout for the course player: no site header or footer, the player fills the screen. */
export default async function PlayerLayout({ children }: { children: React.ReactNode }) {
  return (
    <TimeZoneProvider timeZone={await getTimeZone()}>
      <main id="main" tabIndex={-1} className="flex h-dvh flex-col overflow-hidden outline-none">{children}</main>
    </TimeZoneProvider>
  );
}
