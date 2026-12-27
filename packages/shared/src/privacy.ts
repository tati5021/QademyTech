/**
 * The privacy policy (NFR-005), shown at /privacy. It is a DRAFT: a lawyer has not checked it, and what stands in
 * [square brackets] is for the company or the lawyer to fill in. It says what the site really does, so change it together
 * with the code: a new kind of data, outside service or time limit needs a line here.
 *
 * To publish the checked version: fill every blank, set PRIVACY_POLICY_DRAFT to false and PRIVACY_POLICY_VERSION to its
 * date. UT-PRV-01 fails while a published policy still has a blank.
 */

export const PRIVACY_POLICY_VERSION = '2026-12-27';
/** While true, the page says it is a draft and search engines leave it out. */
export const PRIVACY_POLICY_DRAFT: boolean = true;

export type PolicyBlock = string | { list: string[] } | { caption: string; head: string[]; rows: string[][] };
export interface PolicySection {
  /** Its address on the page: /privacy#<id>. */
  id: string;
  heading: string;
  blocks: PolicyBlock[];
}

/** What is still to be filled in, such as "[support email]". */
export const POLICY_BLANK = /\[[^\][]+\]/g;

export const PRIVACY_POLICY: PolicySection[] = [
  {
    id: 'who-we-are',
    heading: 'Who we are',
    blocks: [
      'Qademy is an online learning site and mobile app run by [legal name of the company], [registered address] (“Qademy”, “we”). We decide why and how your personal data is used. In the law’s words we are the data fiduciary under India’s Digital Personal Data Protection Act, 2023 (DPDP Act), and the controller under the EU and UK General Data Protection Regulation (GDPR).',
      'For any question about your data, write to [privacy email address]. Our [grievance officer or data protection officer] is [name], [phone or postal address]. [If the lawyer says one is needed: our representative in the EU or the UK is (name and address).]',
    ],
  },
  {
    id: 'what-we-collect',
    heading: 'What we collect, and why',
    blocks: [
      'We collect what you give us, what is made as you use Qademy, and, if you use another account to sign in, a little from that service. The last column gives the ground in law under the GDPR. Under the DPDP Act we rely on your consent, or on a use the Act allows without it. [Lawyer to confirm each ground.]',
      {
        caption: 'Everyone with an account',
        head: ['What', 'Why', 'Ground'],
        rows: [
          ['Name, email address, country, and your password in a scrambled form (a hash) that can’t be turned back into the password', 'To create your account, let you in and write to you about it', 'Our contract with you'],
          ['If you sign in with Google, LinkedIn or GitHub: your name, email address and the id that service has for you', 'To let you in without a password', 'Our contract with you'],
          ['Photo, headline, about text, interests, time zone, languages and currency, if you add or choose them', 'To show your profile and fit Qademy to you', 'Our contract with you'],
          ['For each sign-in: when it was, the IP address and the browser. Emailed codes and links are kept in scrambled form', 'To keep you signed in and protect accounts from misuse', 'Our legitimate interest in security'],
          ['Courses you join, pages and videos you open, your place in them, quiz answers, notes, assignments and their files, lab work, goals, badges and certificates', 'To teach: keep your place, mark your work, give certificates, send the reminders you choose and suggest courses', 'Our contract with you'],
          ['Reviews, questions and answers, study group messages, and reports about content', 'To run the community and keep it safe', 'Our contract with you, and our legitimate interest in safety'],
          ['Whether you want offers by email', 'To send them only if you said yes', 'Your consent'],
          ['For the mobile app’s notifications: a code for your phone, and whether it is an iPhone or an Android phone', 'To send the notifications you turned on', 'Your consent'],
        ],
      },
      {
        caption: 'When you buy',
        head: ['What', 'Why', 'Ground'],
        rows: [
          ['What you bought, the price, tax, refunds and invoices, the payment’s number, how you paid and, for a card, its network, type and last 4 digits', 'To give you what you paid for, and to keep the accounts and tax records the law asks for', 'Our contract with you, and legal duties'],
          ['For a gift: the name and email address of the person it is for, and your message', 'To send the gift', 'Our legitimate interest in delivering what was bought'],
          ['For a company: its name, address and GSTIN, and the names and email addresses of the people invited', 'To make invoices and give people their courses', 'Contract, legal duties, and our legitimate interest in serving the company'],
        ],
      },
      'We never receive or keep a full card number, its security code or its expiry date. You type them in Razorpay’s own window.',
      {
        caption: 'Instructors and affiliates',
        head: ['What', 'Why', 'Ground'],
        rows: [
          ['PAN (kept encrypted), the name on it, a picture of the PAN card until it is checked, and GSTIN', 'To check who you are and meet tax rules', 'Legal duties'],
          ['Bank account or UPI ID. It goes to our payout partner; we keep only a masked form and the name on the account', 'To pay you', 'Our contract with you'],
          ['Sales, earnings, payouts and tax withheld', 'To pay you, and to keep accounts', 'Our contract with you, and legal duties'],
          ['For affiliates: your link, how many times it was followed, and commissions', 'To pay you', 'Our contract with you'],
        ],
      },
      'You can use Qademy’s public pages without an account. Our server still sees your IP address, as every website does.',
    ],
  },
  {
    id: 'exams',
    heading: 'Exams with a camera',
    blocks: [
      'Some courses have a supervised exam. Before it starts we ask you to agree to photos from your camera, taken about every 30 seconds until you finish. We also note things such as leaving the exam window. The course’s instructor looks at the photos and notes to decide whether the exam was taken fairly. We don’t use face recognition, and we don’t record sound or video.',
      'If you don’t agree, you can’t take that exam, but you can still use the rest of the course. Photos are deleted 30 days after the review, or after an exam you didn’t pass, and at most 90 days after the exam began.',
    ],
  },
  {
    id: 'ai',
    heading: 'The AI tutor',
    blocks: [
      'When you ask the AI tutor something, your question, the earlier turns of that chat and the matching course text go to Anthropic, whose Claude model writes the answer. We don’t send your name, email address or account. Qademy doesn’t keep the chat once you close it. Please don’t type personal details into it. Answers can be wrong.',
      'Summaries and practice questions are made from course text only.',
    ],
  },
  {
    id: 'who-sees',
    heading: 'Who can see your data',
    blocks: [
      {
        list: [
          'Everyone: reviews, and the name and photo beside them. A certificate’s page shows your name, the course and the date to anyone who has its link or code.',
          'People in the same course: your questions and answers, with your name and photo. In a study group, its members see your messages. The weekly leaderboard shows you only if you join it.',
          'Instructors: your name with your questions, reviews, handed-in work and supervised exams in their courses, and figures about their learners as a whole. They don’t see your email address.',
          'Learners who grade your assignment: your work, without your name.',
          'The company that gave you a course: your name, the email address it invited, and how far you are in the courses it paid for.',
          'Qademy’s staff: what they need for their role. Important staff actions are recorded.',
          'Courts, tax offices and other authorities, when the law requires it.',
          'A new owner, if Qademy is sold or merged. We would tell you first.',
        ],
      },
      'We don’t sell your personal data, and we show no advertising from others.',
    ],
  },
  {
    id: 'services',
    heading: 'Services we use',
    blocks: [
      'These companies handle some data for us, or get it from your browser when you use a feature. [Company to confirm each one, its contract and its country before launch.]',
      {
        caption: 'Outside services',
        head: ['Service', 'What it does', 'What it gets', 'Where'],
        rows: [
          ['Razorpay', 'Takes payments; pays instructors and affiliates', 'Your name and email address, the amount, and the card, bank or UPI details you type', 'India'],
          ['Google, LinkedIn or GitHub', 'Sign-in, only if you choose it', 'That you are signing in to Qademy', '[countries]'],
          ['YouTube or Vimeo', 'Some lesson videos, only after you allow them', 'Your IP address and browser; they can keep information on your device', '[countries]'],
          ['Zoom, or a meeting link the instructor gives', 'Live classes', 'What you give when you join, and your voice, picture and chat. A class may be recorded for the course', '[countries]'],
          ['Anthropic', 'The AI tutor', 'Your question and course text, without who you are', '[countries]'],
          ['PostHog', 'Statistics, only if you allow them', 'What you do on Qademy, under a code, without your name or email address', 'European Union [to confirm]'],
          ['Expo, with Apple or Google', 'Notifications in the mobile app', 'Your phone’s code and the text of the notification', '[countries]'],
          ['jsDelivr', 'Gives your browser the program that runs Python exercises', 'Your IP address and browser', '[countries]'],
          ['[PAN checking service]', 'Checks instructors’ PANs', 'PAN and the name on it', 'India [to confirm]'],
          ['[Email service]', 'Sends our emails', 'Your email address and the email', '[country]'],
          ['[Hosting company]', 'Runs our servers and keeps backups', 'Everything on Qademy, on our behalf', '[country]'],
        ],
      },
      'Error reports stay on our own server and are made without names or email addresses.',
    ],
  },
  {
    id: 'abroad',
    heading: 'Data sent to other countries',
    blocks: [
      'Some of these services work outside your country. We send data abroad only as the DPDP Act allows, and never to a country the Indian government has restricted. For people in the EU and the UK we rely on [an adequacy decision or the standard contractual clauses, for each service]. Write to us for a copy.',
    ],
  },
  {
    id: 'how-long',
    heading: 'How long we keep it',
    blocks: [
      {
        caption: 'Time limits',
        head: ['What', 'How long'],
        rows: [
          ['Your account, learning and community posts', 'Until you delete your account'],
          ['Sign-ins, with IP address and browser', '30 days after they end. Of your last sign-in we then keep only the date'],
          ['Emailed codes and links', '30 days after they end'],
          ['Notifications you have read', '90 days'],
          ['Exam photos', '30 days after the review or a failed exam, at most 90 days after it began'],
          ['Picture of a PAN card', 'Until the check is decided'],
          ['Clicks on affiliate links', 'Up to 90 days'],
          ['Error reports', '90 days'],
          ['Statistics, under a code, if you allowed them', '[period set at PostHog]'],
          ['Backups', 'The newest 14, about two weeks. Deleted data goes from them as they are replaced'],
          ['Orders, invoices, payouts and tax records', '[number of years], as tax and company law require'],
          ['The record of staff actions and important account changes', '[period]'],
          ['Server logs', '[period]'],
        ],
      },
      '[Lawyer to check: the DPDP Rules, 2025 ask for some data and logs to be kept for at least one year from 13 May 2027. The first four limits may have to become longer.]',
    ],
  },
  {
    id: 'your-rights',
    heading: 'Your rights',
    blocks: [
      {
        list: [
          'See your data and take it with you: Account, then Download my data, gives you a file at once.',
          'Correct it: change most things yourself on your Account page, or write to us.',
          'Delete it: Account, then Delete my account. Your personal data is removed at once. We keep orders and invoices for tax, without your name or email address, unless they are a company’s. Questions you asked stay for other learners under “Deleted user”. The record of staff actions stays, and can hold details such as an earlier email address if our staff changed it for you.',
          'Take back your consent: turn off offers and notifications on your Account page, or with the link in an email, and optional cookies under Cookie settings. It is as easy as saying yes, and doesn’t change what was done before.',
          'Object to a use, or ask us to limit it, where the GDPR applies.',
          'Name someone to use your rights if you die or can’t use them yourself, under the DPDP Act: write to us.',
        ],
      },
      'Instructors with courses, and our staff, need to write to us to delete their account, because others depend on it.',
      'We may ask you to show that the account is yours. We answer complaints and requests within [30 days], and never later than the law allows. If you are not happy with our answer, you can complain to the Data Protection Board of India. In the EU or the UK you can also go to your data protection authority at any time.',
    ],
  },
  {
    id: 'decisions',
    heading: 'Decisions made by computer',
    blocks: [
      'Qademy marks quizzes and suggests courses automatically, from what you study and the interests you choose. No decision with a legal or similarly serious effect on you is made by a computer alone. [Lawyer to confirm.]',
    ],
  },
  {
    id: 'children',
    heading: 'Children',
    blocks: [
      'Qademy is for people aged [18] or over. We don’t knowingly collect data from anyone younger. If you believe a child has an account, write to us and we will delete it. [Company and lawyer to decide: under Indian law anyone under 18 needs a parent’s consent that can be checked, and Qademy does not ask for age today.]',
    ],
  },
  {
    id: 'security',
    heading: 'How we protect it',
    blocks: [
      'Passwords are hashed, PANs are encrypted, and staff see only what their role needs. You can add a second step to signing in. We limit repeated attempts to get in, and keep copies of the data in case something breaks. No system is perfectly safe. If your data is exposed, we will tell you and the authorities as the law requires.',
    ],
  },
  {
    id: 'cookies',
    heading: 'Cookies',
    blocks: ['The Cookie settings page lists everything Qademy keeps on your device, and lets you choose the optional kinds. They stay off until you allow them.'],
  },
  {
    id: 'changes',
    heading: 'Changes to this policy',
    blocks: ['We put the date of the newest version at the top. If a change matters to you, we will tell you by email or on the site before it starts, and ask for your consent again where the law requires it.'],
  },
];

/** The blanks still in it, each once. */
export function policyBlanks(policy: readonly PolicySection[] = PRIVACY_POLICY): string[] {
  const texts = policy.flatMap((s) => [s.heading, ...s.blocks.flatMap((b) => (typeof b === 'string' ? [b] : 'list' in b ? b.list : [b.caption, ...b.head, ...b.rows.flat()]))]);
  return [...new Set(texts.flatMap((t) => t.match(POLICY_BLANK) ?? []))];
}
