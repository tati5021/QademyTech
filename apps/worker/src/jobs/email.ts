import nodemailer from 'nodemailer';
import { formatInZone, landingBlocks, type EmailJob } from '@qademy/shared';

/** Send a templated email (FR-NOT-001, FR-NOT-002, FR-NOT-004). Locally, SMTP is Mailpit (http://localhost:8025). */

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? 'localhost',
  port: Number(process.env.SMTP_PORT ?? 1025),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
});
const from = process.env.EMAIL_FROM ?? 'Qademy <no-reply@qademy.test>';

interface Rendered {
  subject: string;
  text: string;
  html: string;
}

const escape = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Simple branded layout: teal header bar, white card, one call-to-action button. */
function layout(heading: string, paragraphs: string[], cta?: { label: string; url: string }, footnote?: string) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#16191d">${p}</p>`).join('');
  const button = cta
    ? `<p style="margin:24px 0"><a href="${escape(cta.url)}" style="display:inline-block;background:#0d6b63;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:12px 24px;border-radius:8px">${escape(cta.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#5b6470">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all;color:#0d6b63">${escape(cta.url)}</span></p>`
    : '';
  const foot = footnote ? `<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#5b6470">${footnote}</p>` : '';
  return `<!doctype html><html><body style="margin:0;background:#f4f6f7;font-family:Inter,Segoe UI,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
      <tr><td style="background:#0d6b63;padding:20px 32px;color:#ffffff;font-size:22px;font-weight:800">qademy</td></tr>
      <tr><td style="padding:32px">
        <h1 style="margin:0 0 16px;font-size:24px;line-height:32px;color:#16191d">${escape(heading)}</h1>
        ${body}${button}${foot}
      </td></tr>
    </table>
  </td></tr></table></body></html>`;
}

const templates: Record<string, (data: Record<string, unknown>) => Rendered> = {
  'password-reset': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const url = String(d.resetUrl);
    const minutes = Number(d.expiresInMinutes ?? 30);
    return {
      subject: 'Reset your Qademy password',
      text: `Hi ${name},\n\nWe received a request to reset the password for your Qademy account. Open this link to choose a new one. It works once and expires in ${minutes} minutes:\n\n${url}\n\nIf you didn't ask for this, you can ignore this email; your password won't change.\n\nQademy`,
      html: layout(
        'Reset your password',
        [`Hi ${escape(name)},`, `We received a request to reset the password for your Qademy account. The link below works once and expires in ${minutes} minutes.`],
        { label: 'Choose a new password', url },
        "If you didn't ask for this, you can ignore this email; your password won't change.",
      ),
    };
  },
  'signup-code': (d) => {
    const code = String(d.code);
    const minutes = Number(d.expiresInMinutes ?? 10);
    return {
      subject: `${code} is your Qademy verification code`,
      text: `Welcome to Qademy!

Enter this code to confirm your email address. It expires in ${minutes} minutes:

${code}

If you didn't try to create a Qademy account, you can ignore this email.

Qademy`,
      html: layout(
        'Confirm your email address',
        [
          'Welcome to Qademy! Enter this code on the sign-up page to confirm your email address.',
          `<span style="display:inline-block;font-size:32px;line-height:40px;font-weight:800;letter-spacing:8px;background:#e6f2f1;color:#0d6b63;padding:12px 20px;border-radius:8px">${escape(code)}</span>`,
          `The code expires in ${minutes} minutes.`,
        ],
        undefined,
        "If you didn't try to create a Qademy account, you can ignore this email.",
      ),
    };
  },
  'account-exists': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const loginUrl = String(d.loginUrl);
    const resetUrl = String(d.resetUrl);
    return {
      subject: 'You already have a Qademy account',
      text: `Hi ${name},

Someone (hopefully you) tried to create a Qademy account with this email address, but you already have one.

Log in: ${loginUrl}
Forgot your password? ${resetUrl}

If this wasn't you, you can ignore this email.

Qademy`,
      html: layout(
        'You already have an account',
        [
          `Hi ${escape(name)},`,
          'Someone (hopefully you) tried to create a Qademy account with this email address, but you already have one. Log in instead.',
          `Forgot your password? <a href="${escape(resetUrl)}" style="color:#0d6b63;font-weight:700">Reset it here</a>.`,
        ],
        { label: 'Log in', url: loginUrl },
        "If this wasn't you, you can ignore this email.",
      ),
    };
  },
  'purchase-receipt': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const items = (Array.isArray(d.items) ? d.items : []) as { title: string; price: string }[];
    const invoice = String(d.invoiceNumber ?? '');
    // In the buyer's time zone (FR-ACC-007); India time when the job doesn't say.
    const paidOn = d.paidAt ? formatInZone(String(d.paidAt), 'longDate', d.timeZone ? String(d.timeZone) : null) : '';
    const total = String(d.total ?? '');
    // FR-PAY-005: the coupon used, and what it took off (the course prices above are after it).
    const coupon = d.coupon && typeof d.coupon === 'object' ? (d.coupon as { code: string; discount: string }) : null;
    const couponLabel = coupon ? `Coupon ${coupon.code}` : '';
    // FR-ADM-007: what each sale took off.
    const sales = (Array.isArray(d.sales) ? d.sales : []) as { name: string; discount: string }[];
    const paidWith = d.paidWith ? String(d.paidWith) : '';
    const learnUrl = String(d.learnUrl);
    const ordersUrl = String(d.ordersUrl);
    const what = items.length === 1 ? items[0].title : `${items.length} courses`;
    const taxInvoice = d.taxInvoiceNumber ? String(d.taxInvoiceNumber) : '';
    const gst = d.gst ? String(d.gst) : '';
    const gstLabel = `Includes GST (${Number(d.gstRatePct ?? 18)}%)`;
    const attached = taxInvoice ? `Your tax invoice ${taxInvoice} is attached as a PDF.` : 'Your receipt is attached as a PDF.';
    const rows = items
      .map((i) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e1e4e8">${escape(i.title)}</td><td style="padding:8px 0;border-bottom:1px solid #e1e4e8;text-align:right;white-space:nowrap">${escape(i.price)}</td></tr>`)
      .join('');
    // FR-PAY-008: a subscription says how long it is paid for instead.
    const access = d.access ? String(d.access) : '';
    const action = d.action ? String(d.action) : 'Start learning';
    const table =
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:22px;color:#16191d">${rows}` +
      (coupon ? `<tr><td style="padding:8px 0 0;color:#5b616b">${escape(couponLabel)} (included above)</td><td style="padding:8px 0 0;text-align:right;color:#5b616b">−${escape(coupon.discount)}</td></tr>` : '') +
      sales.map((x) => `<tr><td style="padding:8px 0 0;color:#5b616b">${escape(x.name)} (included above)</td><td style="padding:8px 0 0;text-align:right;color:#5b616b">−${escape(x.discount)}</td></tr>`).join('') +
      `<tr><td style="padding:12px 0 0;font-weight:700">Total paid</td><td style="padding:12px 0 0;text-align:right;font-weight:700">${escape(total)}</td></tr>` +
      (gst ? `<tr><td style="padding:4px 0 0;color:#5b616b">${escape(gstLabel)}</td><td style="padding:4px 0 0;text-align:right;color:#5b616b">${escape(gst)}</td></tr>` : '') +
      (paidWith ? `<tr><td style="padding:4px 0 0;color:#5b616b">Paid with</td><td style="padding:4px 0 0;text-align:right;color:#5b616b">${escape(paidWith)}</td></tr>` : '') +
      '</table>';
    return {
      subject: `Your Qademy receipt for ${what}`,
      text: `Hi ${name},

Thank you for your purchase. ${access || `You now have full access to ${what}.`}

Receipt ${invoice}${paidOn ? `, paid on ${paidOn}` : ''}
${items.map((i) => `${i.title}: ${i.price}`).join('\n')}${coupon ? `
${couponLabel} (included above): −${coupon.discount}` : ''}${sales.map((x) => `
${x.name} (included above): −${x.discount}`).join('')}
Total paid: ${total}${gst ? `
${gstLabel}: ${gst}` : ''}${paidWith ? `
Paid with: ${paidWith}` : ''}

${attached}

${action}: ${learnUrl}
Your purchases: ${ordersUrl}

Qademy`,
      html: layout(
        'Thank you for your purchase',
        [
          `Hi ${escape(name)},`,
          access ? escape(access) : `You now have full access to <b>${escape(what)}</b>.`,
          `<span style="font-size:13px;color:#5b616b">Receipt ${escape(invoice)}${paidOn ? ` · Paid on ${escape(paidOn)}` : ''}</span>`,
          table,
          `<span style="font-size:13px;color:#5b616b">${escape(attached)}</span>`,
        ],
        { label: action, url: learnUrl },
        `You can download invoices for all your purchases at <a href="${escape(ordersUrl)}" style="color:#0d6b63">${escape(ordersUrl)}</a>.`,
      ),
    };
  },
  // FR-PAY-010: to the person a course was bought for, who may not have an account.
  gift: (d) => {
    const name = d.name ? String(d.name) : 'there';
    const [from, course, url] = [d.from, d.course, d.url].map(String);
    const message = d.message ? String(d.message) : '';
    const how = 'Open your gift, then log in or create a free account. The course is then yours to keep, and there is nothing to pay.';
    const note = 'The link works for one person, so please don’t share it. If you weren’t expecting this, you can ignore it: we won’t email you about anything else.';
    return {
      subject: `${from} has given you a course on Qademy`,
      text: `Hi ${name},

${from} has bought you the course ${course} on Qademy, an online learning site.
${message ? `
Their message:
${message}
` : ''}
${how}

Open your gift: ${url}

${note}

Qademy`,
      html: layout(
        'You have a gift',
        [
          `Hi ${escape(name)},`,
          `<b>${escape(from)}</b> has bought you the course <b>${escape(course)}</b> on Qademy, an online learning site.`,
          ...(message ? [`<span style="display:block;border-left:4px solid #0d6b63;padding-left:12px">${escape(message).replace(/\n/g, '<br>')}</span>`] : []),
          escape(how),
        ],
        { label: 'Open your gift', url },
        escape(note),
      ),
    };
  },
  // FR-PAY-012: to an employee their company bought courses for, who may not have an account.
  'team-invite': (d) => {
    const name = d.name ? String(d.name) : 'there';
    const [from, company, url] = [d.from, d.company, d.url].map(String);
    const courses = (d.courses as string[] | undefined) ?? [];
    const lead = `${from} has invited you to learn on Qademy, an online learning site, with ${company}. These courses are paid for:`;
    const sees = `If you join, ${company} sees your name, and when you start and finish these courses and how far you are. It sees nothing else of what you do on Qademy.`;
    const note = 'The link works for one person, so please don’t share it. If you weren’t expecting this, you can ignore it.';
    return {
      subject: `${company} has courses for you on Qademy`,
      text: `Hi ${name},

${lead}
${courses.map((c) => `- ${c}`).join('\n')}

${sees}

See the invitation: ${url}

${note}

Qademy`,
      html: layout(`Learn with ${company}`, [`Hi ${escape(name)},`, `${escape(lead)}<br>${courses.map((c) => `• <b>${escape(c)}</b>`).join('<br>')}`, escape(sees)], { label: 'See the invitation', url }, escape(note)),
    };
  },
  // FR-PAY-008: before each automatic charge.
  'subscription-renewing': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [plan, price, until, url] = [d.plan, d.price, d.until, d.url].map(String);
    const what = `Your ${plan.toLowerCase()} renews automatically on ${until}. ${price} will be charged to the payment method you chose.`;
    const then = 'You don’t need to do anything. If you don’t want to renew, cancel before that day: nothing more is charged, and your courses stay open until then. Payments are not refunded.';
    return {
      subject: `Your Qademy subscription renews on ${until}`,
      text: `Hi ${name},

${what}

${then}

See or cancel your subscription: ${url}

Qademy`,
      html: layout('Your subscription renews soon', [`Hi ${escape(name)},`, escape(what), escape(then)], { label: 'See or cancel my subscription', url }, 'You get this email before each automatic charge because you chose automatic renewal.'),
    };
  },
  // FR-PAY-008: an automatic charge failed, and is tried again.
  'subscription-renewal-failed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [plan, price, until, url] = [d.plan, d.price, d.until, d.url].map(String);
    const what = `We couldn’t take the payment of ${price} for your ${plan.toLowerCase()}. We’ll try again over the next days, so please check that your account has enough money.`;
    const then = `Your courses stay open until ${until}. If the payment still hasn’t gone through by then, your subscription ends and nothing more is charged. Your progress is kept.`;
    return {
      subject: 'Your Qademy subscription payment didn’t go through',
      text: `Hi ${name},

${what}

${then}

See your subscription: ${url}

Qademy`,
      html: layout('Your payment didn’t go through', [`Hi ${escape(name)},`, escape(what), escape(then)], { label: 'See my subscription', url }, 'If you don’t want to renew, cancel your subscription on the same page.'),
    };
  },
  // FR-PAY-009: before a subscription ends, for those without automatic renewal.
  'subscription-ending': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [plan, until, url] = [d.plan, d.until, d.url].map(String);
    const what = `Your ${plan.toLowerCase()} is paid for until ${until}. It doesn’t renew by itself, so nothing is charged unless you pay for the next period.`;
    const then = 'If you do nothing, your subscription courses close on that day. Your progress is kept for when you come back, and courses you bought stay yours.';
    return {
      subject: `Your Qademy subscription ends on ${until}`,
      text: `Hi ${name},

${what}

${then}

Renew or cancel: ${url}

Qademy`,
      html: layout('Your subscription is ending', [`Hi ${escape(name)},`, escape(what), escape(then)], { label: 'Renew my subscription', url }, 'To stop these reminders, cancel your subscription on the same page.'),
    };
  },
  welcome: (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const coursesUrl = String(d.coursesUrl);
    const learningUrl = String(d.learningUrl);
    return {
      subject: 'Welcome to Qademy',
      text: `Hi ${name},

Welcome to Qademy! Your account is ready.

Find a course: ${coursesUrl}
Many courses let you try their first pages for free before you enrol. Once you start one, it waits for you in My learning, and Qademy remembers where you stopped, on any device.

My learning: ${learningUrl}

You get this email because you just created a Qademy account with this address. If that wasn't you, reset the password from the log-in page or contact support.

Qademy`,
      html: layout(
        'Welcome to Qademy',
        [
          `Hi ${escape(name)},`,
          'Your account is ready. Find a course to start with: many let you try their first pages for free before you enrol.',
          `Once you start a course, it waits for you in <a href="${escape(learningUrl)}" style="color:#0d6b63;font-weight:700">My learning</a>, and Qademy remembers where you stopped, on any device.`,
        ],
        { label: 'Explore courses', url: coursesUrl },
        "You get this email because you just created a Qademy account with this address. If that wasn't you, reset the password from the log-in page or contact support.",
      ),
    };
  },
  'account-deleted': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const signupUrl = String(d.signupUrl);
    return {
      subject: 'Your Qademy account has been deleted',
      text: `Hi ${name},

Your Qademy account has been deleted, as you asked. Your profile, sign-ins, course progress, quiz scores, certificates, notes and notifications have been removed, and you have been signed out everywhere.

Records of your purchases are kept, without your name or email, because the law requires them for tax.

You are welcome back at any time: you can create a new account with this email address.
${signupUrl}

If you did not delete your account, contact support straight away.

Qademy`,
      html: layout(
        'Your account has been deleted',
        [
          `Hi ${escape(name)},`,
          'Your Qademy account has been deleted, as you asked. Your profile, sign-ins, course progress, quiz scores, certificates, notes and notifications have been removed, and you have been signed out everywhere.',
          'Records of your purchases are kept, without your name or email, because the law requires them for tax.',
          'You are welcome back at any time: you can create a new account with this email address.',
        ],
        { label: 'Create a new account', url: signupUrl },
        'If you did not delete your account, contact support straight away.',
      ),
    };
  },
  // FR-ADM-001: an admin suspended, reactivated or deleted the account.
  'account-suspended': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const reason = String(d.reason ?? '');
    return {
      subject: 'Your Qademy account has been suspended',
      text: `Hi ${name},

Your Qademy account has been suspended, so you can't log in for now. You have been signed out everywhere.

The reason given:
${reason}

Your courses, progress and purchases are kept, and are there again if the account is reactivated. To ask about this, reply to this email or contact Qademy support.

Qademy`,
      html: layout(
        'Your account has been suspended',
        [
          `Hi ${escape(name)},`,
          "Your Qademy account has been suspended, so you can't log in for now. You have been signed out everywhere.",
          `The reason given:<br><span style="display:block;margin-top:8px;padding:12px 16px;background:#f4f6f7;border-radius:8px;white-space:pre-wrap">${escape(reason)}</span>`,
          'Your courses, progress and purchases are kept, and are there again if the account is reactivated.',
        ],
        undefined,
        'To ask about this, reply to this email or contact Qademy support.',
      ),
    };
  },
  'account-reactivated': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const url = String(d.loginUrl);
    return {
      subject: 'Your Qademy account is active again',
      text: `Hi ${name},

Your Qademy account has been reactivated. You can log in again, and your courses, progress and purchases are where you left them.

Log in: ${url}

Qademy`,
      html: layout(
        'Your account is active again',
        [`Hi ${escape(name)},`, 'Your Qademy account has been reactivated. You can log in again, and your courses, progress and purchases are where you left them.'],
        { label: 'Log in', url },
      ),
    };
  },
  'account-updated': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const changes = Array.isArray(d.changes) ? d.changes.map(String) : [];
    const note = d.note ? String(d.note) : '';
    return {
      subject: 'Your Qademy account was changed',
      text: `Hi ${name},

A Qademy administrator changed your account:
${changes.map((c) => `- ${c}`).join('\n')}
${note ? `\nTheir note:\n${note}\n` : ''}
If you didn't ask for this, reply to this email or contact Qademy support.

Qademy`,
      html: layout(
        'Your account was changed',
        [
          `Hi ${escape(name)},`,
          'A Qademy administrator changed your account:',
          `<ul style="margin:0;padding-left:20px">${changes.map((c) => `<li>${escape(c)}</li>`).join('')}</ul>`,
          ...(note ? [`Their note:<br><span style="display:block;margin-top:8px;padding:12px 16px;background:#f4f6f7;border-radius:8px;white-space:pre-wrap">${escape(note)}</span>`] : []),
        ],
        undefined,
        "If you didn't ask for this, reply to this email or contact Qademy support.",
      ),
    };
  },
  'instructor-welcome': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const payout = String(d.payout ?? '');
    const url = String(d.url);
    return {
      subject: 'You can now teach on Qademy',
      text: `Hi ${name},

You accepted the Qademy Instructor Terms, and your account is now an instructor account. Open the course builder to start your first course: every course is reviewed before it is published.

Payouts will go to: ${payout}
Before your first payout, Qademy checks your identity and tax details.

${url}

If you didn't apply to teach, reply to this email or contact Qademy support.

Qademy`,
      html: layout(
        'You can now teach on Qademy',
        [
          `Hi ${escape(name)},`,
          'You accepted the Qademy Instructor Terms, and your account is now an instructor account. Build your first course in the course builder: every course is reviewed before it is published.',
          `Payouts will go to <b>${escape(payout)}</b>. Before your first payout, Qademy checks your identity and tax details.`,
        ],
        { label: 'Open the course builder', url },
        "If you didn't apply to teach, reply to this email or contact Qademy support.",
      ),
    };
  },
  /** FR-PAY-007: an admin agreed a share with one instructor, or put them back on the standard one. */
  'revenue-share-changed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const before = Number(d.before);
    const now = Number(d.now);
    const url = String(d.url);
    const how = 'It applies to sales made from now on, and is worked out on the price without GST. Earlier sales keep the share they were made with.';
    return {
      subject: `Your revenue share on Qademy is now ${now}%`,
      text: `Hi ${name},

Your share of each standard sale of your courses has changed.
Before: ${before}%
Now: ${now}%

${how}

${url}

If you didn't expect this, contact Qademy support.

Qademy`,
      html: layout(
        `Your revenue share is now ${now}%`,
        [`Hi ${escape(name)},`, 'Your share of each standard sale of your courses has changed.', `Before: ${before}%<br>Now: <b>${now}%</b>`, how],
        { label: 'See your share', url },
        "If you didn't expect this, contact Qademy support.",
      ),
    };
  },

  /** FR-INS-020, FR-NOT-002: a payout reached the instructor's bank account or UPI ID. */
  'payout-sent': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [amount, tds, tdsRate, net, period, url] = [d.amount, d.tds, d.tdsRate, d.net, d.period, d.url].map(String);
    const to = d.destination ? String(d.destination) : 'your account';
    const lines = [`Earnings: ${amount} (${period})`, `TDS withheld (${tdsRate}): ${tds}`, `Sent to you: ${net}`];
    return {
      subject: `Qademy sent you ${net}`,
      text: `Hi ${name},

Qademy has paid out your earnings to ${to}.

${lines.join('\n')}

The TDS is reported against your PAN. Banks can take up to a working day to show the money.

See your earnings and statements: ${url}

Qademy`,
      html: layout(
        `${net} is on its way to you`,
        [`Hi ${escape(name)},`, `Qademy has paid out your earnings to <b>${escape(to)}</b>.`, lines.map(escape).join('<br>'), 'The TDS is reported against your PAN. Banks can take up to a working day to show the money.'],
        { label: 'See your earnings', url },
      ),
    };
  },
  /** FR-INS-020: the bank or UPI app refused a payout; the money stays in the balance. */
  'payout-failed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [net, detailsUrl] = [d.net, d.detailsUrl].map(String);
    const reason = d.reason ? String(d.reason) : 'The bank or UPI app refused it.';
    const what = 'The money stays in your balance and is sent with your next payout. Please check that your payout details are right, or give new ones.';
    return {
      subject: 'Your Qademy payout couldn’t be sent',
      text: `Hi ${name},

We couldn't send your payout of ${net}.
${reason}

${what}

${detailsUrl}

Qademy`,
      html: layout('Your payout couldn’t be sent', [`Hi ${escape(name)},`, `We couldn’t send your payout of <b>${escape(net)}</b>.`, escape(reason), what], { label: 'Check your payout details', url: detailsUrl }),
    };
  },
  /** FR-ADM-006: finance is checking a payout before sending it. The reason is never given. */
  // FR-ADM-005: a moderator hid, removed or restored something the person wrote. Always sent.
  'content-moderated': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const action = String(d.action);
    const what = String(d.what ?? 'something you wrote');
    const reason = String(d.reason ?? '');
    const note = d.note ? String(d.note) : '';
    const quoted = String(d.text ?? '').slice(0, 300);
    const url = String(d.url);
    const done = action === 'remove' ? 'removed' : action === 'restore' ? 'restored' : 'hid';
    const subject = action === 'restore' ? 'Your post on Qademy is visible again' : action === 'remove' ? 'A moderator removed your post on Qademy' : 'A moderator hid your post on Qademy';
    const lead = action === 'restore' ? `A moderator restored ${what}. Everyone can see it again.` : `A moderator ${done} ${what}${action === 'hide' ? ', so others can’t see it' : ''}. It was found to be ${reason}.`;
    const after = action === 'restore' ? '' : 'Please keep to Qademy’s community rules: be kind, stay on the course, and don’t advertise. If you think this was a mistake, reply to this email.';
    return {
      subject,
      text: `Hi ${name},

${lead}
${quoted ? `\n“${quoted}”\n` : ''}${note ? `\nFrom the moderator: ${note}\n` : ''}${after ? `\n${after}\n` : ''}
${url}

Qademy`,
      html: layout(
        subject.replace(' on Qademy', ''),
        [`Hi ${escape(name)},`, escape(lead), ...(quoted ? [`<i>“${escape(quoted)}”</i>`] : []), ...(note ? [`From the moderator: ${escape(note)}`] : []), ...(after ? [escape(after)] : [])],
        { label: action === 'remove' ? 'Open the course' : 'See it', url },
      ),
    };
  },

  // FR-PAY-011: an affiliate's links were suspended, or count again.
  'affiliate-status': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const url = String(d.url);
    const title = d.suspended ? 'Your affiliate links are suspended' : 'Your affiliate links count again';
    const lines = d.suspended
      ? ['From now on, sales from your Qademy affiliate links earn no commission.', `Why: ${String(d.reason)}`, 'What you earned before stays in your balance. If you have questions, reply to this email or contact Qademy support.']
      : ['Sales from your Qademy affiliate links earn commission again, from now on.'];
    return {
      subject: title,
      text: `Hi ${name},\n\n${lines.join('\n\n')}\n\n${url}\n\nQademy`,
      html: layout(title, [`Hi ${escape(name)},`, ...lines.map(escape)], { label: 'Open the affiliate page', url }),
    };
  },
  'payout-held': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const [net, url] = [d.net, d.url].map(String);
    const what = 'Qademy is checking it before sending it. You don’t need to do anything; we’ll email you when it is sent. If you have questions, reply to this email or contact Qademy support.';
    return {
      subject: 'Your Qademy payout is on hold',
      text: `Hi ${name},

Your payout of ${net} is on hold.
${what}

${url}

Qademy`,
      html: layout('Your payout is on hold', [`Hi ${escape(name)},`, `Your payout of <b>${escape(net)}</b> is on hold.`, what], { label: 'See your earnings', url }),
    };
  },

  'payout-details-changed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const payout = String(d.payout ?? '');
    const before = d.before ? String(d.before) : '';
    const url = String(d.url);
    return {
      subject: 'Your Qademy payout details were changed',
      text: `Hi ${name},

The payout details on your Qademy instructor account were changed.
${before ? `Before: ${before}\n` : ''}Now: ${payout}

If you didn't make this change, contact Qademy support at once, and change your password.

${url}

Qademy`,
      html: layout(
        'Your payout details were changed',
        [
          `Hi ${escape(name)},`,
          'The payout details on your Qademy instructor account were changed.',
          `${before ? `Before: ${escape(before)}<br>` : ''}Now: <b>${escape(payout)}</b>`,
        ],
        { label: 'See your payout details', url },
        "If you didn't make this change, contact Qademy support at once, and change your password.",
      ),
    };
  },
  'instructor-verification': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const pan = String(d.pan ?? '');
    const url = String(d.url);
    const outcome = String(d.outcome);
    const reason = String(d.reason ?? '');
    if (outcome === 'submitted') {
      return {
        subject: 'We have your identity and tax details',
        text: `Hi ${name},

Thank you: we have your identity and tax details (PAN ${pan}). Qademy checks them before your first payout, usually within two working days, and emails you when they are checked.

${url}

If you didn't send these details, contact Qademy support at once, and change your password.

Qademy`,
        html: layout(
          'We have your identity and tax details',
          [`Hi ${escape(name)},`, `Thank you: we have your identity and tax details (PAN <b>${escape(pan)}</b>). Qademy checks them before your first payout, usually within two working days, and emails you when they are checked.`],
          { label: 'See your verification', url },
          "If you didn't send these details, contact Qademy support at once, and change your password.",
        ),
      };
    }
    if (outcome === 'verified') {
      return {
        subject: 'Your identity and tax details are verified',
        text: `Hi ${name},

Your identity and tax details (PAN ${pan}) are verified, so your earnings can be paid out. The copy of your PAN card has been deleted.

${url}

Qademy`,
        html: layout(
          'Your details are verified',
          [`Hi ${escape(name)},`, `Your identity and tax details (PAN <b>${escape(pan)}</b>) are verified, so your earnings can be paid out. The copy of your PAN card has been deleted.`],
          { label: 'See your verification', url },
        ),
      };
    }
    return {
      subject: 'Please check your identity and tax details',
      text: `Hi ${name},

We couldn't verify the identity and tax details you gave (PAN ${pan}), so they have been sent back. The copy of your PAN card has been deleted.

Why: ${reason}

Correct them and send them again, with a clear copy of your PAN card:
${url}

Qademy`,
      html: layout(
        'Please check your details',
        [
          `Hi ${escape(name)},`,
          `We couldn't verify the identity and tax details you gave (PAN <b>${escape(pan)}</b>), so they have been sent back. The copy of your PAN card has been deleted.`,
          `Why: ${escape(reason)}`,
          'Correct them and send them again, with a clear copy of your PAN card.',
        ],
        { label: 'Check your details', url },
      ),
    };
  },
  'account-closed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const reason = String(d.reason ?? '');
    return {
      subject: 'Your Qademy account has been deleted',
      text: `Hi ${name},

A Qademy administrator has deleted your account. Your profile, sign-ins, course progress, quiz scores, certificates, notes and notifications have been removed, and you have been signed out everywhere.

The reason given:
${reason}

Records of your purchases are kept, without your name or email, because the law requires them for tax.

If you think this is a mistake, reply to this email or contact Qademy support.

Qademy`,
      html: layout(
        'Your account has been deleted',
        [
          `Hi ${escape(name)},`,
          'A Qademy administrator has deleted your account. Your profile, sign-ins, course progress, quiz scores, certificates, notes and notifications have been removed, and you have been signed out everywhere.',
          `The reason given:<br><span style="display:block;margin-top:8px;padding:12px 16px;background:#f4f6f7;border-radius:8px;white-space:pre-wrap">${escape(reason)}</span>`,
          'Records of your purchases are kept, without your name or email, because the law requires them for tax.',
        ],
        undefined,
        'If you think this is a mistake, reply to this email or contact Qademy support.',
      ),
    };
  },
  // An optional notification (FR-NOT-002, FR-NOT-007): the notification itself, then why it was sent and a link that
  // turns this kind of email off, without logging in. The List-Unsubscribe headers come with the job.
  notification: (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const title = String(d.title ?? 'A notification from Qademy');
    const body = String(d.body ?? '');
    const url = d.url ? String(d.url) : null;
    const cta = d.ctaLabel ? String(d.ctaLabel) : 'Open on Qademy';
    const unsubscribeUrl = String(d.unsubscribeUrl);
    const settingsUrl = String(d.settingsUrl);
    const topic = String(d.topic ?? 'these');
    const reason = String(d.reason ?? '');
    const paragraphs = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    return {
      subject: title,
      text: `Hi ${name},\n\n${title}\n\n${paragraphs.join('\n\n')}${url ? `\n\n${d.ctaLabel ? cta : 'Open it on Qademy'}: ${url}` : ''}\n\n--\n${reason}\nStop getting "${topic}" emails: ${unsubscribeUrl}\nChoose all your notifications: ${settingsUrl}\n\nQademy`,
      html: layout(
        title,
        [`Hi ${escape(name)},`, ...paragraphs.map((p) => escape(p).replace(/\n/g, '<br>'))],
        url ? { label: cta, url } : undefined,
        `${escape(reason)}<br><a href="${escape(unsubscribeUrl)}" style="color:#0d6b63">Unsubscribe from “${escape(topic)}” emails</a> · <a href="${escape(settingsUrl)}" style="color:#0d6b63">Choose your notifications</a>`,
      ),
    };
  },
  /** FR-NOT-005: offers and news, to people who chose them. */
  newsletter: (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const subject = String(d.subject);
    const blocks = landingBlocks(String(d.body ?? ''));
    const url = d.url ? String(d.url) : null;
    const button = String(d.buttonLabel ?? '');
    const unsubscribeUrl = String(d.unsubscribeUrl);
    const settingsUrl = String(d.settingsUrl);
    const topic = String(d.topic);
    const reason = String(d.reason);
    const sender = String(d.sender ?? 'Qademy');
    return {
      subject: d.test ? `[Test] ${subject}` : subject,
      text: `Hi ${name},\n\n${blocks.map((b) => (b.kind === 'heading' ? b.text.toUpperCase() : b.text)).join('\n\n')}${url ? `\n\n${button}: ${url}` : ''}\n\n--\n${reason}\nStop getting "${topic}" emails: ${unsubscribeUrl}\nChoose all your notifications: ${settingsUrl}\n\n${sender}`,
      html: layout(
        subject,
        [`Hi ${escape(name)},`, ...blocks.map((b) => (b.kind === 'heading' ? `<span role="heading" aria-level="2" style="font-size:19px;line-height:28px;font-weight:700">${escape(b.text)}</span>` : escape(b.text)))],
        url ? { label: button, url } : undefined,
        `${escape(reason)}<br><a href="${escape(unsubscribeUrl)}" style="color:#0d6b63">Unsubscribe from “${escape(topic)}” emails</a> · <a href="${escape(settingsUrl)}" style="color:#0d6b63">Choose your notifications</a><br>${escape(sender)}`,
      ),
    };
  },
  'certificate-issued': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const course = String(d.courseTitle ?? 'your course');
    // For a whole learning path (FR-CRT-004).
    const what = d.path ? 'every course in the learning path ' : '';
    const kind = d.path ? 'combined certificate' : 'certificate of completion';
    const code = String(d.code ?? '');
    const url = String(d.certificateUrl);
    return {
      subject: `Your certificate for ${course}`,
      text: `Hi ${name},

Congratulations! You have completed ${what}${course}, and your ${kind} is ready.

View and download it: ${url}
Certificate ID: ${code}

Anyone you share the link with (an employer, for example) can check that it is genuine.

Qademy`,
      html: layout(
        'Congratulations, you did it!',
        [
          `Hi ${escape(name)},`,
          `You have completed ${what}<b>${escape(course)}</b>, and your ${kind} is ready.`,
          `<span style="font-size:13px;color:#5b616b">Certificate ID</span><br><span style="font-size:18px;font-weight:700;letter-spacing:1px">${escape(code)}</span>`,
        ],
        { label: 'View your certificate', url },
        'Anyone you share the link with (an employer, for example) can check that it is genuine. You can download it as a PDF from the same page.',
      ),
    };
  },
  /** FR-ACC-006: a code for two-step sign-in, or for changing it. */
  'two-step-code': (d) => {
    const code = String(d.code);
    const minutes = Number(d.expiresInMinutes ?? 10);
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const what = String(d.purposeText ?? 'finish signing in');
    const signIn = d.purpose === 'SIGN_IN';
    const ignore = signIn
      ? "If this wasn't you, someone knows your password: change it now. Without this code they can't get in."
      : "If this wasn't you, change your password now. Nothing changes without this code.";
    return {
      subject: `${code} is your Qademy ${signIn ? 'sign-in' : 'security'} code`,
      text: `Hi ${name},\n\nEnter this code to ${what}. It expires in ${minutes} minutes:\n\n${code}\n\nNever give this code to anyone, including Qademy staff.\n\n${ignore}\n\nQademy`,
      html: layout(
        signIn ? 'Your sign-in code' : 'Your security code',
        [
          `Hi ${escape(name)},`,
          `Enter this code to ${escape(what)}.`,
          `<span style="display:inline-block;font-size:32px;line-height:40px;font-weight:800;letter-spacing:8px;background:#e6f2f1;color:#0d6b63;padding:12px 20px;border-radius:8px">${escape(code)}</span>`,
          `The code expires in ${minutes} minutes. Never give it to anyone, including Qademy staff.`,
        ],
        undefined,
        ignore,
      ),
    };
  },
  /** FR-ACC-006: two-step sign-in was turned on or off, new backup codes were made, or a backup code was used. */
  'two-step-changed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const url = String(d.accountUrl);
    const left = Number(d.backupCodesLeft ?? 0);
    const reason = d.reason ? String(d.reason) : '';
    const say: Record<string, { subject: string; lines: string[] }> = {
      on: {
        subject: 'Two-step sign-in is on for your Qademy account',
        lines: ['Two-step sign-in is now on: each time you log in, we’ll email you a code to enter after your password.', 'You were signed out on your other devices. Keep your backup codes somewhere safe: each gets you in once if you can’t reach your email.'],
      },
      off: {
        subject: 'Two-step sign-in is off for your Qademy account',
        lines: ['Two-step sign-in was turned off: you’ll log in with your password alone. Your backup codes no longer work.'],
      },
      'off-by-support': {
        subject: 'Qademy support turned off two-step sign-in',
        lines: [`Qademy support turned off two-step sign-in for your account${reason ? `, because: ${reason}` : ''}. Your backup codes no longer work.`, 'You can turn it on again under Account › Signing in.'],
      },
      'backup-codes': {
        subject: 'New backup codes for your Qademy account',
        lines: ['New backup codes were made for two-step sign-in. Your old backup codes no longer work.'],
      },
      'backup-code-used': {
        subject: 'A backup code was used to log in to Qademy',
        lines: [`A backup code was just used to log in to your account. You have ${left} ${left === 1 ? 'backup code' : 'backup codes'} left.`, left <= 3 ? 'Make new ones under Account › Signing in.' : 'Each code works only once.'],
      },
    };
    const s = say[String(d.change)] ?? say.on;
    return {
      subject: s.subject,
      text: `Hi ${name},\n\n${s.lines.join('\n\n')}\n\nYour account: ${url}\n\nIf this wasn't you, change your password right away and contact support.\n\nQademy`,
      html: layout(s.subject, [`Hi ${escape(name)},`, ...s.lines.map(escape)], { label: 'Open your account', url }, "If this wasn't you, change your password right away and contact support."),
    };
  },
  'password-changed': (d) => {
    const name = String(d.name ?? '').split(' ')[0] || 'there';
    const url = String(d.loginUrl);
    return {
      subject: 'Your Qademy password was changed',
      text: `Hi ${name},\n\nThe password for your Qademy account was just changed, and you've been signed out on all devices.\n\nLog in: ${url}\n\nIf you didn't do this, reset your password right away and contact support.\n\nQademy`,
      html: layout(
        'Your password was changed',
        [`Hi ${escape(name)},`, "The password for your Qademy account was just changed, and you've been signed out on all devices."],
        { label: 'Log in', url },
        "If you didn't do this, reset your password right away and contact support.",
      ),
    };
  },
};

export async function sendEmail(job: EmailJob): Promise<void> {
  const render = templates[job.template];
  if (!render) throw new Error(`Unknown email template "${job.template}"`);
  const { subject, text, html } = render(job.data);
  const attachments = job.attachments?.map((a) => ({ filename: a.filename, contentType: a.contentType, content: Buffer.from(a.contentBase64, 'base64') }));
  await transport.sendMail({ from, to: job.to, subject, text, html, attachments, headers: job.headers });
  console.log(`Sent "${job.template}" email`);
}
