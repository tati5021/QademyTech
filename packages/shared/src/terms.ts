/**
 * The Terms of Use (sign-up asks everyone to accept them), shown at /terms. They are a DRAFT: a lawyer has not checked
 * them, and what stands in [square brackets] is for the company or the lawyer to fill in or decide. They say what the site
 * really does, so change them together with the code.
 *
 * To publish the checked version: fill every blank, set TERMS_DRAFT to false and TERMS_VERSION to its date. UT-TRM-01 fails
 * while published terms still have a blank. An account keeps the date it accepted the terms (`termsAcceptedAt`), which says
 * which version that was. Nothing asks people again after a change yet.
 */
import type { PolicySection } from './privacy';

export const TERMS_VERSION = '2026-12-27';
/** While true, the page says they are a draft and search engines leave it out. */
export const TERMS_DRAFT: boolean = true;

export const TERMS: PolicySection[] = [
  {
    id: 'agreement',
    heading: 'About these terms',
    blocks: [
      'These terms are the agreement between you and [legal name of the company], [registered address] (“Qademy”, “we”), for using the Qademy website and mobile app. You accept them when you create an account. If you don’t agree with them, please don’t create one.',
      'People who teach also accept the Instructor Terms, and people who earn from links the Affiliate Terms. The privacy policy says how we use your data.',
    ],
  },
  {
    id: 'account',
    heading: 'Your account',
    blocks: [
      {
        list: [
          'You must be [18] or over. [Company and lawyer to decide, together with the privacy policy: sign-up does not ask for age today.]',
          'Give your real name, as it goes on your certificates, and an email address you can read.',
          'Your account is for you alone. Don’t share it or your password, and tell us if you think someone else has used it.',
          'You can delete your account at any time on your Account page. You then lose your progress, your certificates and the courses you bought, so download your data first. Staff, and instructors with courses, write to us instead.',
        ],
      },
    ],
  },
  {
    id: 'courses',
    heading: 'What you may do with courses',
    blocks: [
      'When you join a course, you may use it yourself, to learn. It is not sold to you: the instructor, or Qademy, keeps the rights to it.',
      {
        list: [
          'You may download the files a course offers, and keep lectures in the mobile app to watch without a connection. They are for you alone, and the app removes its lectures when you log out.',
          'You may use code from the lessons in your own work, unless the course says otherwise. [Lawyer to confirm: instructors’ terms don’t say this today.]',
          'You may not copy, record, sell, share or publish a course, or teach from it, without its owner’s permission.',
        ],
      },
      'A course you bought, or joined for free, stays open to you for as long as Qademy runs it, even if it is no longer on sale. We may take a course away if the law or somebody’s rights require it. [Lawyer to confirm: whether money must be given back if you paid for it.] Instructors can change their courses, and each change is reviewed before you see it.',
    ],
  },
  {
    id: 'buying',
    heading: 'Prices and paying',
    blocks: [
      {
        list: [
          'Prices are in Indian rupees and include GST. A price in another currency is only a guide: you pay in rupees, and your bank may add its own charges.',
          'In some countries we offer lower prices. They are for people who live there.',
          'You see the full price before you pay. Razorpay takes the payment; we never see your full card number.',
          'You can use one coupon in an order, and each coupon once. Coupons and sales end on the day shown and can’t be used on something already bought.',
          'You get the course as soon as the payment is confirmed, and an invoice or receipt by email and under Purchases.',
          'If a price is plainly a mistake, we may cancel the order and give all the money back.',
        ],
      },
    ],
  },
  {
    id: 'subscriptions',
    heading: 'Subscriptions',
    blocks: [
      'A subscription opens every course in the subscription catalog for a month or a year, paid in advance. It doesn’t renew by itself unless you choose automatic renewal. We remind you 3 days before a month ends and 14 days before a year ends, and nothing is charged unless you pay again.',
      'If you choose automatic renewal, we charge the payment method you chose the same price each time the month or year ends, until you cancel. We email you the date and the amount before each charge. If a charge fails, we try again over the next days and your courses stay open for up to 4 days; if it still fails, the subscription ends. A new price never applies to a renewal you already agreed to. [Lawyer to confirm this meets the RBI’s rules on recurring payments and the consumer rules on automatic renewals.]',
      'You can cancel at any time on the Subscribe page. This stops automatic charges and the reminders, and the courses stay open until the time you paid for is over. After that they close, but your progress is kept and courses you bought stay yours. Courses can join or leave the subscription catalog.',
    ],
  },
  {
    id: 'refunds',
    heading: 'No refunds',
    blocks: [
      'Payments are not refunded. This goes for courses, subscriptions, gifts and company seats, also if you change your mind or don’t finish. Before you pay, look at the course’s page and open its free preview pages, if it has any.',
      'You can cancel a subscription at any time, and it stays open until the time you paid for is over.',
      '[Lawyer to confirm which cases the law still requires money back for, such as being charged twice, paying without getting the course, or a course that is broken or not as described.] If one of these happens to you, write to [support email address] with your receipt number.',
      'If you live in the EU or the UK, you may have 14 days to withdraw from a purchase. [Lawyer to complete: whether this right ends once you open the course, the consent needed at checkout, and the withdrawal button the EU has asked for since 19 June 2026. Checkout has neither today.]',
      'Nothing here takes away a right the law gives you as a consumer.',
    ],
  },
  {
    id: 'gifts-and-teams',
    heading: 'Gifts and company seats',
    blocks: [
      'A gift is for one person. We email them a private link, and whoever opens it first and accepts it, with any account, gets the course. You can have it sent again or to a corrected address until then, five times in all. Only give us an email address of someone who won’t mind hearing from us.',
      'A company buys seats: each is one course for one person. A seat can be taken back and given to someone else until the course is started. Then the course belongs to that person, also after they leave the company. While they are in the company’s team, its manager sees how far they are.',
    ],
  },
  {
    id: 'conduct',
    heading: 'Being fair to others',
    blocks: [
      {
        list: [
          'Treat people with respect: no harassment, hate, threats or sexual content.',
          'Post only what you have the right to post, and nothing illegal or misleading.',
          'No advertising or spam, and no pretending to be someone else.',
          'Do your own assignments, quizzes and exams.',
          'Don’t try to break into Qademy, get round its limits, spread harmful software, or collect its pages or people’s data with automatic tools.',
          'Use the code editor and practice projects to learn, not to run other work on them.',
        ],
      },
      'You can report a review, question, answer or study group message with Report. A moderator looks at it and may hide or remove it. The person who wrote it is told why, but not who reported it.',
    ],
  },
  {
    id: 'your-content',
    heading: 'What you post',
    blocks: [
      'What you write or upload stays yours. You let us keep it, show it and copy it as far as needed to run Qademy: for example, your review on the course’s page, or your assignment to the instructor and, in some courses, to other learners without your name. This ends when it is deleted. Questions you asked stay for other learners after you delete your account, without your name.',
      'What learners write is their own opinion, not Qademy’s.',
    ],
  },
  {
    id: 'exams',
    heading: 'Assessments and certificates',
    blocks: [
      'A certificate says that you completed a course on Qademy. It is not a degree, a licence or an official qualification, unless the course’s page says so.',
      'Some exams are supervised. You agree to camera photos before each one, and leaving the exam three times hands it in. The instructor looks at the photos and decides whether a pass counts. If you think a decision is wrong, write to us.',
      'We may cancel a certificate that was earned by cheating. We will give you the reason.',
    ],
  },
  {
    id: 'live',
    heading: 'Live classes',
    blocks: ['Live classes meet in Zoom or at the instructor’s own meeting link, and those services have their own terms. A class may be recorded and added to the course, with what you say, show and write in it. An instructor may move or cancel a class.'],
  },
  {
    id: 'ai',
    heading: 'The AI tutor',
    blocks: ['The AI tutor, the summaries and the practice questions are made by a computer and can be wrong. Check what matters. They are not advice about health, law or money.'],
  },
  {
    id: 'suspension',
    heading: 'If something goes wrong with an account',
    blocks: [
      'We may remove what you posted, or suspend or close your account, if you seriously or repeatedly break these terms, or if the law requires it. We tell you the reason by email. Where we can, we warn you first. If you think we are wrong, write to us and a person will look at it again.',
      'If we close your account for breaking these terms, what you paid is not refunded. [Lawyer to confirm.]',
    ],
  },
  {
    id: 'service',
    heading: 'The service, and what we answer for',
    blocks: [
      'We work to keep Qademy running and correct, but it can stop for repairs or faults, and we can’t promise that it always works or that a course will get you a job or a result. Instructors write their own courses; we review them before they are published.',
      '[Lawyer to complete: how far Qademy answers for losses, such as up to the amount you paid in the last 12 months.] We never limit what we answer for where the law doesn’t allow it, such as for fraud, or for death or injury caused by our carelessness.',
      'If Qademy closes for good, we will tell you at least [number of days] before, so that you can finish courses and download your data.',
    ],
  },
  {
    id: 'copyright',
    heading: 'If somebody uses your work',
    blocks: ['If something on Qademy uses your work without permission, write to [address for copyright notices]. Say what the work is, where it is on Qademy, and how to reach you. We look into it and remove what shouldn’t be there.'],
  },
  {
    id: 'complaints',
    heading: 'Complaints, law and courts',
    blocks: [
      'Write to our grievance officer: [name], [email address], [phone], [postal address]. We confirm a complaint within [48 hours] and settle it within [one month]. [Lawyer to check against India’s e-commerce and intermediary rules, which may set shorter times for reported posts.]',
      'These terms follow the law of India, and the courts of [city] decide disputes. If you are a consumer, you keep the protection of the law where you live, and may go to the courts there.',
    ],
  },
  {
    id: 'changes',
    heading: 'Changes to these terms',
    blocks: ['The date of the newest version is at the top. If a change matters to you, we will tell you by email or on the site at least [30 days] before it starts. If you don’t agree, you can delete your account. A change doesn’t alter what you have already bought.'],
  },
];
