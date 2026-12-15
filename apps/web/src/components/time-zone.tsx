'use client';

import { createContext, useContext } from 'react';
import { DEFAULT_TIME_ZONE } from '@qademy/shared';

const TimeZoneContext = createContext<string>(DEFAULT_TIME_ZONE);

/** Gives client components the signed-in person's time zone (FR-ACC-007); India time for guests. */
export function TimeZoneProvider({ timeZone, children }: { timeZone: string; children: React.ReactNode }) {
  return <TimeZoneContext.Provider value={timeZone}>{children}</TimeZoneContext.Provider>;
}

/** The time zone to show dates and times in. */
export const useTimeZone = () => useContext(TimeZoneContext);
