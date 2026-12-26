import type { Messages, SiteLanguage } from '@qademy/shared';
import { hi } from './hi';

/** The translations of each language but English, which is in the code. */
export const MESSAGES: Partial<Record<SiteLanguage, Messages>> = { hi };
