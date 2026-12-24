/**
 * Seats for teams (FR-PAY-012): a company buys seats, each one course for one person, in one payment with one invoice in
 * its name. Its manager invites employees by email and gives them courses; an employee joins with any account, sees what the
 * manager will see, and then has the courses. A seat not used yet can be taken back and given to someone else.
 */
import { isEmailAddress } from './gifts';
import { isGstin } from './invoice';

export const BUSINESS_LIMITS = {
  name: { min: 2, max: 80 },
  address: 300,
  seatsPerCourse: 500,
  coursesPerOrder: 20,
  /** Payment companies refuse larger single payments unless asked: ₹5,00,000. */
  orderMinor: 50_000_000,
  invitesAtOnce: 50,
  /** Invitation emails for one person, and new invitations a company can make in 24 hours, so it can't be used to send mail to many. */
  sends: 5,
  invitesPerDay: 200,
} as const;

export const BusinessErrorCode = {
  INVALID: 'BUSINESS_INVALID',
  /** The person has no company yet. */
  NO_COMPANY: 'BUSINESS_NOT_SET_UP',
  COMPANY_EXISTS: 'BUSINESS_EXISTS',
  MEMBER_NOT_FOUND: 'TEAM_MEMBER_NOT_FOUND',
  NO_SEATS: 'TEAM_NO_SEATS_LEFT',
  /** The course was started with this seat. */
  SEAT_USED: 'TEAM_SEAT_USED',
  TOO_MANY: 'TEAM_INVITED_TOO_OFTEN',
  INVITE_NOT_FOUND: 'TEAM_INVITE_NOT_FOUND',
  INVITE_USED: 'TEAM_INVITE_USED',
  ALREADY_IN: 'TEAM_ALREADY_IN',
} as const;

/** The first two digits of a GSTIN: the state it is registered in, which decides between CGST with SGST and IGST. */
export const GST_STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
  '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};

/** What invoices say about the company. */
export interface CompanyDetails {
  name: string;
  gstin: string | null;
  /** Lines separated by line breaks. */
  address: string | null;
}

const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function companyDetails(input: { name?: unknown; gstin?: unknown; address?: unknown }): CompanyDetails {
  const address = typeof input.address === 'string' ? input.address.split(/\r\n?|\n/).map(line).filter(Boolean).join('\n') : '';
  return { name: line(input.name), gstin: line(input.gstin).replace(/\s/g, '').toUpperCase() || null, address: address || null };
}

export function companyProblems(c: CompanyDetails): Partial<Record<keyof CompanyDetails, string>> {
  const problems: Partial<Record<keyof CompanyDetails, string>> = {};
  const { min, max } = BUSINESS_LIMITS.name;
  if (c.name.length < min || c.name.length > max) problems.name = `Give the company’s name, ${min} to ${max} characters.`;
  // It goes into emails to people who may not know Qademy.
  else if (/https?:|www\.|[<>]/i.test(c.name)) problems.name = 'Leave links out of the name.';
  if (c.gstin && !(isGstin(c.gstin) && GST_STATES[c.gstin.slice(0, 2)])) problems.gstin = 'That isn’t a GSTIN. It has 15 characters, like 29ABCDE1234F1Z5.';
  if (c.address && (c.address.length > BUSINESS_LIMITS.address || c.address.split('\n').length > 6)) problems.address = `Use at most ${BUSINESS_LIMITS.address} characters and 6 lines.`;
  else if (c.gstin && !c.address) problems.address = 'Give the address the GSTIN is registered at: a tax invoice needs it.';
  return problems;
}

/** Seats being bought: how many of each course. */
export interface SeatRequest {
  slug: string;
  seats: number;
}
export function seatProblem(items: SeatRequest[]): string | null {
  const { coursesPerOrder, seatsPerCourse } = BUSINESS_LIMITS;
  if (!items.length) return 'Choose at least one course.';
  if (items.length > coursesPerOrder) return `Buy seats for at most ${coursesPerOrder} courses at a time.`;
  if (new Set(items.map((i) => i.slug)).size !== items.length) return 'A course is there twice.';
  if (items.some((i) => !Number.isInteger(i.seats) || i.seats < 1 || i.seats > seatsPerCourse)) return `Give a whole number of seats, 1 to ${seatsPerCourse}, for each course.`;
  return null;
}

/** POST /api/business/quote: what the seats cost now. The usual prices, less a sale running now; never regional ones. */
export interface SeatQuote {
  lines: { slug: string; title: string; seats: number; usualMinor: number; unitMinor: number; sale: string | null; totalMinor: number }[];
  totalMinor: number;
  currency: string;
}

export interface Invitee {
  email: string;
  name: string | null;
}
/** People typed or pasted one per line (or with commas): "asha@acme.in" or "Asha Rao <asha@acme.in>". Twice counts once. */
export function parseInvitees(text: string): { people: Invitee[]; wrong: string[] } {
  const people = new Map<string, Invitee>();
  const wrong: string[] = [];
  for (const entry of text.split(/[\n\r,;]+/).map(line).filter(Boolean)) {
    const m = /^(.*?)<([^<>]+)>$/.exec(entry);
    const email = (m ? m[2] : entry).trim().toLowerCase();
    const name = m ? m[1].replace(/^["']|["']$/g, '').trim().slice(0, 80) || null : null;
    if (!isEmailAddress(email)) wrong.push(entry);
    else if (!people.has(email)) people.set(email, { email, name });
  }
  return { people: [...people.values()], wrong };
}

/**
 * A seat someone was given: `waiting` until they join; `own` when they had the course already, so the seat is not needed and
 * nothing of their learning is shown.
 */
export type SeatState = 'waiting' | 'not-started' | 'learning' | 'completed' | 'own';
export const SEAT_STATE_LABEL: Record<SeatState, string> = {
  waiting: 'Not joined yet',
  'not-started': 'Not started',
  learning: 'Learning',
  completed: 'Completed',
  own: 'Has it already',
};
/** Only a seat whose course wasn't started goes back. */
export const canTakeBack = (state: SeatState) => state !== 'learning' && state !== 'completed';

export interface TeamSeat {
  slug: string;
  title: string;
  state: SeatState;
  /** Null unless the course is open through the seat. */
  progressPct: number | null;
  givenAt: string;
  completedAt: string | null;
}
export interface TeamMember {
  id: string;
  /** The address invited, which need not be that of their account. */
  email: string | null;
  name: string | null;
  sentAt: string | null;
  joinedAt: string | null;
  /** How many more times the invitation can be sent; 0 once they joined. */
  sendsLeft: number;
  seats: TeamSeat[];
}
export interface TeamCourse {
  slug: string;
  title: string;
  bought: number;
  /** Bought less given; a seat someone started stays given after they leave. */
  left: number;
  started: number;
  completed: number;
}
/** A company whose courses this person has. */
export interface TeamMembership {
  id: string;
  company: string;
  joinedAt: string;
  courses: { slug: string; title: string }[];
}
/** GET /api/business, and the reply to every change. */
export interface BusinessView {
  company: CompanyDetails | null;
  courses: TeamCourse[];
  members: TeamMember[];
  memberships: TeamMembership[];
}

/** GET /api/business/join/:token: what an invitation shows, before logging in too. */
export interface TeamInviteView {
  company: string;
  from: string;
  courses: { slug: string; title: string }[];
  state: 'open' | 'joined';
  signedIn: boolean;
  /** The signed-in person joined with this invitation. */
  mine: boolean;
}

/** "10 seats", "1 seat". */
export const seatCount = (n: number) => `${n} ${n === 1 ? 'seat' : 'seats'}`;
