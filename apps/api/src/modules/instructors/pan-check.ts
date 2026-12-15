import { Logger } from '@nestjs/common';
import type { PanCheckResult } from '@qademy/shared';

/**
 * The automatic PAN check (FR-ADM-009): is this PAN in the Income Tax Department's register, and in whose name? Run
 * when an instructor gives their details; a finance or super admin then compares the result with the PAN card.
 *
 * PAN_CHECK_PROVIDER = sandbox | off. Empty = the sandbox outside production, off in production. With it off, details
 * are still taken and marked "not checked", and the reviewer approves only with a note saying how they checked them.
 * A real provider (a PAN verification API, such as those from Razorpay, Cashfree or Signzy) is added here, in
 * checkPan, once an account and keys are chosen.
 *
 * The sandbox answers by the PAN's four digits, so every outcome can be tried:
 *   0000  not in the register          9999  registered to another name ("REGISTERED NAME ON FILE")
 *   8888  the check fails (unchecked)  any other  registered to the name given
 */
export type PanCheckProvider = 'SANDBOX';

export function panCheckProvider(env: NodeJS.ProcessEnv = process.env): PanCheckProvider | null {
  const production = env.NODE_ENV === 'production';
  switch ((env.PAN_CHECK_PROVIDER ?? '').trim().toLowerCase()) {
    case 'off':
      return null;
    case 'sandbox':
      return production ? null : 'SANDBOX';
    default:
      return production ? null : 'SANDBOX';
  }
}

export interface PanCheck {
  result: PanCheckResult;
  /** The name the register holds (MATCH and MISMATCH). */
  registeredName: string | null;
  provider: PanCheckProvider | null;
  checkedAt: Date | null;
}

const logger = new Logger('PanCheck');
const same = (a: string, b: string) => a.replace(/[^\p{L}]/gu, '').toUpperCase() === b.replace(/[^\p{L}]/gu, '').toUpperCase();

/** Check the PAN and name. Never throws: a check that can't be made is UNCHECKED. */
export async function checkPan(pan: string, legalName: string): Promise<PanCheck> {
  const provider = panCheckProvider();
  if (!provider) return { result: 'UNCHECKED', registeredName: null, provider: null, checkedAt: null };
  try {
    const registeredName = await sandboxRegister(pan, legalName);
    if (registeredName === null) return { result: 'NOT_FOUND', registeredName: null, provider, checkedAt: new Date() };
    return { result: same(registeredName, legalName) ? 'MATCH' : 'MISMATCH', registeredName, provider, checkedAt: new Date() };
  } catch (err) {
    logger.warn(`The PAN check failed: ${(err as Error).message}`);
    return { result: 'UNCHECKED', registeredName: null, provider, checkedAt: null };
  }
}

/** The sandbox register: the name a PAN is registered to, or null if it isn't. */
async function sandboxRegister(pan: string, legalName: string): Promise<string | null> {
  const digits = pan.slice(5, 9);
  if (digits === '0000') return null;
  if (digits === '8888') throw new Error('the sandbox register is unavailable for this PAN');
  if (digits === '9999') return 'REGISTERED NAME ON FILE';
  return legalName.toUpperCase();
}
