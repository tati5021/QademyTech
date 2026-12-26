import { apiSend } from '@/lib/api';

/**
 * Ask Qademy for a meeting's address and open it in a new tab; returns what went wrong, or "". The tab is opened at once,
 * as browsers block one opened after the answer, and never gets a hold of this page.
 */
export async function openMeeting(path: string): Promise<string> {
  const tab = window.open('', '_blank');
  if (tab) tab.opener = null;
  try {
    const { url } = await apiSend<{ url: string }>('POST', path);
    if (tab) tab.location.replace(url);
    else window.location.assign(url);
    return '';
  } catch (err) {
    tab?.close();
    return (err as Error).message;
  }
}
