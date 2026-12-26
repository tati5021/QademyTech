import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { clientReporter } from '@shared/error-reports';
import { ApiError } from './api';
import { API } from './site';

const toReport = clientReporter('mobile', `${Platform.OS} ${Constants.expoConfig?.version ?? ''}`.trim());

/** Tells Qademy's server about an error in the app: what broke and where, never who was using it (NFR-016). */
export function reportError(error: unknown) {
  // An answer of the server, or no connection: the server has its own reports.
  if (error instanceof ApiError) return;
  try {
    const report = toReport(error, '');
    if (report) void fetch(`${API}/client-errors`, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) }).catch(() => {});
  } catch {
    // Reporting must never be what breaks the app.
  }
}

interface ErrorUtils {
  getGlobalHandler(): (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler(handler: (error: unknown, isFatal?: boolean) => void): void;
}

/** Errors that no screen caught; React Native goes on to handle them as before. */
export function reportUncaught() {
  const utils = (globalThis as { ErrorUtils?: ErrorUtils }).ErrorUtils;
  if (!utils) return;
  const before = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    reportError(error);
    before(error, isFatal);
  });
}
