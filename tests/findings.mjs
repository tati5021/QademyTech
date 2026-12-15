/**
 * Observations from building and running the test bed that are not test failures: gaps against the FRD,
 * design risks and small code issues. Reviewed by hand; the report lists them as they are written here.
 * Severity: High (fix before launch), Medium (plan a fix), Low (tidy-up), Info (known and accepted for now).
 */
export const findings = [
  {
    id: 'F-01', severity: 'Medium', requirements: ['NFR-003'],
    title: 'Password hashing uses scrypt; the FRD names bcrypt or Argon2',
    detail:
      'packages/db/src/password-hash.ts uses Node\'s scrypt (N=16384, r=8, p=1). scrypt is an accepted memory-hard algorithm, ' +
      'but it is not what NFR-003 says. Either update NFR-003 to allow scrypt or move to Argon2id; the stored format records ' +
      'the algorithm, so old hashes can keep working during a move.',
  },
  {
    id: 'F-02', severity: 'Medium', requirements: ['NFR-003'],
    title: 'There is no general API rate limit',
    detail:
      'NFR-003 asks for rate limits on log-in and the APIs. Today only log-in (5 failures per email), sign-up codes ' +
      '(60 s apart, 5 an hour) and reset emails (60 s apart) are limited, each per email. Nothing limits requests per IP ' +
      'address, so one client can try many emails quickly. Add a global throttle (for example @nestjs/throttler backed by Redis).',
  },
  {
    id: 'F-03', severity: 'Medium', requirements: ['NFR-003', 'NFR-009'],
    title: 'Log-in lockout counts live in one API process\'s memory',
    detail:
      'AuthService keeps failure counts in a Map, so they are lost when the API restarts and are not shared when more than ' +
      'one API process runs (NFR-009 asks for horizontal scaling). The code already notes this as a TODO; move the counts to Redis.',
  },
  {
    id: 'F-04', severity: 'Low', requirements: ['NFR-003'],
    title: 'Anyone who knows an email can lock its owner out for 15 minutes',
    detail:
      'Five wrong passwords lock the email, whoever sends them (API-LOG-05). This is the usual trade-off of per-account lockout. ' +
      'Once per-IP limits exist (F-02), consider a challenge such as a CAPTCHA instead of a hard lock.',
  },
  {
    id: 'F-05', severity: 'Low', requirements: ['FR-ACC-001'],
    title: 'The "password must differ from the email" check in sign-up can never trigger',
    detail:
      'SignupService.createAccount refuses a password equal to the email, but every valid email contains a dot, which the ' +
      'password rules do not allow, so the rules check always refuses such a password first. The check is harmless but dead code.',
  },
  {
    id: 'F-07', severity: 'Low', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    title: 'The API refuses an email with spaces around it, although the services trim it',
    detail:
      'Log-in, sign-up and forgot-password requests with " name@example.com " get 400 from the email validator before ' +
      'the trim() in the service runs (found by the first run of API-LOG-02). The web forms trim the email first, so people ' +
      'using the site are not affected; other API clients are. Trim in the request DTOs (a class-transformer @Transform) ' +
      'or remove the unreachable trim() calls.',
  },
  {
    id: 'F-08', severity: 'Medium', requirements: ['FR-ACC-002'],
    title: 'Google, LinkedIn and GitHub sign-in are built but not yet tried with real provider apps',
    detail:
      'Without GOOGLE_, LINKEDIN_ and GITHUB_CLIENT_ID and _CLIENT_SECRET, each provider is a local test sign-in page, and ' +
      'that is what API-OAU-01..04 and UI-23 test. Before launch, register an app with each provider (redirect URI ' +
      '<APP_URL>/auth/oauth/<google|linkedin|github>/callback), set the keys and sign in with real accounts once. LinkedIn ' +
      'needs its "Sign In with LinkedIn using OpenID Connect" product enabled. Set AUTH_SECRET, which signs the sign-in cookies.',
  },
  {
    id: 'F-09', severity: 'Info', requirements: ['NFR-003'],
    title: 'HTTPS and the Secure cookie flag can only be checked on a deployed environment',
    detail:
      'Locally the site runs on plain HTTP and the session cookie is sent without Secure (it is added when NODE_ENV is production). ' +
      'Check both on staging before launch.',
  },
  {
    id: 'F-10', severity: 'Low', requirements: ['FR-DSC-005'],
    title: 'The course packages still carry the old browser-side sign-in gate, which the site no longer uses',
    detail:
      'Each package under COURSES_DIR includes js/access-gate.js, learning-record.js and dashboard-return.js from an older ' +
      'prototype (a localStorage sign-in flag, 5 free pages, then a yearly subscription). The site now serves the player ' +
      'without them: the API removes them from index.html, refuses to serve them, and builds each learner’s content on the ' +
      'server, with pages they may not open replaced by a locked notice (API-LRN-02, API-LRN-03). The files are unused but ' +
      'still in the course repository; remove them there when the packages are next updated.',
  },
  {
    id: 'F-11', severity: 'Info', requirements: ['FR-DSC-004', 'FR-PAY-001'],
    title: 'Course prices are set in the catalog file, and study times are estimates',
    detail:
      'Prices live in packages/db/catalog/programming-languages.json (priceMinor, in paise). Six Python courses cost ₹750 ' +
      '(Python Essentials 1 and 2, PCPP1 File Processing, PCPP1 GUI Programming in Python, Python for Testing 1 and 2); Advanced OOP in Python, ' +
      'PCPP1 Working with RESTful APIs and JavaScript Essentials 1 and 2 cost ₹1,250, and Best Practices and Standardization and Python for Data Analytics 101 cost ₹500; the ' +
      'other five (the C and C++ courses) are free. Checkout charges the listed price, with no tax added on top. Study times on the course page are ' +
      'worked out by the importer (reading at 180 words a minute, plus time for code, labs and each quiz’s own time limit), ' +
      'not measured. The subtitles in the same file are drafts for review.',
  },
  {
    id: 'F-12', severity: 'High', requirements: ['FR-LRN-007', 'FR-CRT-001'],
    title: 'Quiz scores are worked out in the learner’s browser',
    detail:
      'The packages’ player marks quizzes and tests in the browser, and an enrolled learner’s content includes the correct ' +
      'answers. The site records the score the player reports (POST /learning/player/:slug/progress), so a learner could ' +
      'report a pass without taking a quiz. This is acceptable for progress ticks, but certificates (FR-CRT-001) should not ' +
      'rely on it. Certificates are now built and are earned by completing every page, quiz pages included, so a learner ' +
      'who fakes quiz passes can earn a certificate. Before certificates are relied on (by employers, for example), keep the ' +
      'answers on the server and mark quizzes and the final test there.',
  },
  {
    id: 'F-13', severity: 'Info', requirements: ['FR-LRN-003', 'FR-LRN-011'],
    title: 'Labs count as complete when they are opened',
    detail:
      'The player does not check a learner’s lab code against expected results, and reports nothing about it, so a lab page ' +
      'is complete as soon as it is opened, like a text page. Automatic checks (FR-LRN-011) would let labs complete only ' +
      'when solved.',
  },
  {
    id: 'F-14', severity: 'Info', requirements: ['FR-LRN-001', 'NFR-005'],
    title: 'Python courses load their Python runtime from a public CDN',
    detail:
      'The packages’ player loads Pyodide 0.26.4 from cdn.jsdelivr.net the first time a Python page runs code. If the CDN ' +
      'is slow or blocked (some company networks), Python code pages cannot run. Hosting Pyodide with the site would remove ' +
      'the dependency; a Content-Security-Policy for the player would then not need to allow the CDN.',
  },
  {
    id: 'F-15', severity: 'Medium', requirements: ['FR-PAY-002'],
    title: 'Razorpay is built but not yet tried with real Razorpay test keys',
    detail:
      'No Razorpay keys are set, so the site uses its test checkout, and the tests cover that path, the signature checks ' +
      '(UT-PAY-01) and refusing forged payments (API-PAY-06). Before launch: put Razorpay test-mode keys in .env, buy a course ' +
      'with Razorpay’s test cards and UPI ids, then set up the webhook (payment.captured, order.paid, payment.failed) to ' +
      '<site>/api/payments/webhooks/razorpay with RAZORPAY_WEBHOOK_SECRET, and keep automatic capture on in the Razorpay dashboard.',
  },
  {
    id: 'F-16', severity: 'Medium', requirements: ['FR-PAY-004', 'FR-DSH-003'],
    title: 'Tax invoices need the seller details, and the GST rules should be confirmed by an accountant',
    detail:
      'Paid orders get a tax invoice PDF (emailed and on Purchases) once SELLER_GSTIN, SELLER_LEGAL_NAME, SELLER_ADDRESS and ' +
      'SELLER_STATE_NAME are set; until then they get receipts with no GST. Prices include GST at GST_RATE_PCT (18%), under ' +
      'SAC INVOICE_SAC (999293). Learners give no state at checkout, so every invoice charges CGST and SGST in the seller\u2019s ' +
      'state; buyers in other states would normally be charged IGST, and buyers outside India may not be charged Indian GST ' +
      'at all. Confirm the rate, SAC code and place of supply with an accountant, and collect the state at checkout if ' +
      'needed. Refunds are not part of the requirements (FR-PAY-006 was withdrawn in FRD 1.3); any refund is made by hand ' +
      'in the Razorpay dashboard.',
  },
  {
    id: 'F-17', severity: 'Medium', requirements: ['FR-DSC-007', 'FR-DSC-004'],
    title: 'The home page still shows sample courses with made-up ratings, prices and partners',
    detail:
      'Found in the browser journeys (UI-01 screenshots). The home page\u2019s Trending courses and other sections come from ' +
      'apps/web/src/content/home.ts, which says it is SAMPLE CONTENT: courses that are not in the catalog, invented ' +
      'instructors, ratings such as 4.7 (12,480), struck-through list prices and Bestseller badges, and "Partner 1" to ' +
      '"Partner 6" in the band above the footer. The course pages deliberately show "No ratings yet" (WEB-10), so the two ' +
      'disagree. Before launch, fill these sections from the catalog API (FR-DSC-007) and remove the invented ratings and partners.',
  },
  {
    id: 'F-18', severity: 'Low', requirements: ['NFR-013', 'FR-ACC-001'],
    title: 'On phones the header has no Log in link',
    detail:
      'Found in UI-15. Below 640 px the header shows search, cart and Sign up, but hides Log in (site-header.tsx: "hidden ' +
      'sm:inline-flex"), and there is no menu that offers it. A returning learner on a phone has to open Sign up and follow ' +
      '"Already have an account? Log in". Showing Log in (or an account icon) on small screens would remove the detour.',
  },
  {
    id: 'F-19', severity: 'Info', requirements: ['NFR-011'],
    title: 'The browser journeys ran against the development servers',
    detail:
      'The screenshots come from `npm run dev`, so they show Next.js\u2019s development badge (the "N" in the bottom-left ' +
      'corner), and pages are compiled on first visit, so timings are not representative. Run the journeys against a ' +
      'production build (next build && next start) before release to check speed (NFR-007) and the final look.',
  },
  {
    id: 'F-20', severity: 'Medium', requirements: ['NFR-002', 'FR-LRN-001'],
    title: 'Hosted lesson videos are loaded from their own address, which is neither signed nor limited to enrolled learners',
    detail:
      'Pages that learners may not open are replaced before they leave the server, so the video address of a locked page ' +
      'never reaches them. But an enrolled learner can copy the address of a video (or HLS stream) and share it, and ' +
      'anyone with it can watch, because the address does not expire. NFR-002 asks for signed, expiring video URLs; ' +
      'they come with uploading and converting videos (FR-INS-003), when Qademy hosts the files itself. Until then, ' +
      'instructors should use a host that can sign addresses, or accept the risk for free or preview content.',
  },
  {
    id: 'F-21', severity: 'Info', requirements: ['FR-LRN-002', 'FR-LRN-003'],
    title: 'The place in a video is kept in the browser, and watching a video does not yet count towards completion',
    detail:
      'The video player remembers where the learner stopped each video in localStorage, so the video carries on there in ' +
      'the same browser but not on another device. A page with a video is complete when opened, like any reading page; ' +
      'the 90%-watched rule of FR-LRN-003 would need the player to report how much was watched to the API.',
  },
  {
    id: 'F-22', severity: 'Medium', requirements: ['FR-INS-001'],
    title: 'Payout details have only been saved through the local sandbox, not RazorpayX',
    detail:
      'With PAYOUTS_PROVIDER=razorpayx the API creates a RazorpayX contact and fund account (POST /v1/contacts and ' +
      '/v1/fund_accounts) and keeps the fund account id. That needs RazorpayX turned on for the Razorpay account, and it ' +
      'has not been tried with real keys: the tests use the sandbox, which returns a made-up token. Try it with RazorpayX ' +
      'test-mode keys before launch, including a refused account, which should show "Our payment partner couldn\u2019t ' +
      'save these payout details".',
  },
  {
    id: 'F-23', severity: 'Low', requirements: ['FR-INS-001', 'FR-INS-020'],
    title: 'Only Indian bank accounts and UPI IDs can be given for payouts',
    detail:
      'RazorpayX pays out within India only, so instructors outside India cannot finish the application. Payouts abroad ' +
      '(for example through Stripe Connect, which the FRD names for international cards) would need another payout ' +
      'method and provider.',
  },
  {
    id: 'F-24', severity: 'Medium', requirements: ['FR-INS-001'],
    title: 'The Instructor Terms are a working draft written for the build, not reviewed by a lawyer',
    detail:
      'The seven sections in packages/shared/src/instructor.ts (INSTRUCTOR_TERMS) cover courses, review, the licence to ' +
      'Qademy, prices, payouts, conduct and changes, but the wording, the licence and the liability sentence need legal ' +
      'review, as do tax (TDS) and the revenue share figures, before real instructors accept them. A reviewed version ' +
      'should be published with a new INSTRUCTOR_TERMS_VERSION, which asks instructors to accept it again.',
  },
  {
    id: 'F-25', severity: 'Medium', requirements: ['FR-ADM-009'],
    title: 'PANs are checked only by the local sandbox: no PAN verification provider is connected',
    detail:
      'The automatic PAN check (apps/api/src/modules/instructors/pan-check.ts) has a sandbox that answers by the PAN\u2019s ' +
      'four digits; in production it is off, so every PAN is marked "not checked" and the finance admin approves only with ' +
      'a note saying how they checked it. Choose a PAN verification API (such as Razorpay, Cashfree or Signzy), add it to ' +
      'checkPan with its keys, and try it with real PANs before launch. Set DATA_ENCRYPTION_KEY in production and keep it ' +
      'with the database backups: without it the PANs kept so far can\u2019t be read.',
  },
];
