# Qademy roles and responsibilities

Who uses qademy.tech, what each of them is responsible for, and what each can do. The list covers the people, the staff roles and the systems that act on the site. It is recorded as of 26 December 2026 and matches section 2.3 of the FRD, `../Qademy_Functional_Requirements_Document.docx` (version 1.11).

**Built** means the site does it today and the test bed checks it. **Partly built** means it works and is checked with a stand-in, but has not been tried with the real service or phone (the Claude API, Zoom, Expo). **Planned** means the FRD asks for it but it is not built yet; the requirement ID says where. Build status for every requirement is in [Requirements.md](Requirements.md).

## How roles work

- **One account, several roles.** Every account is a learner. It can also be an instructor, a staff member, or both. For example, an instructor can enrol in other courses as a learner.
- **Roles stored on an account.**
  - `roles` holds LEARNER, INSTRUCTOR, ADMIN and BUSINESS_ADMIN.
  - Staff also have one `adminRole`: SUPER_ADMIN, CONTENT_MODERATOR, FINANCE or SUPPORT.
  - An ADMIN with no `adminRole` is treated as a super admin.
- **Who gives roles.**
  - A learner with a verified email becomes an instructor by applying: they accept the Instructor Terms and give payout details (FR-INS-001).
  - Super admins and support admins can also make an account an instructor, or take that role away.
  - Only super admins give or take away staff roles.
  - Both happen in Admin › Users, and the change applies to the person's open sessions straight away.
- **Status of an account.**
  - *Active*: can log in.
  - *Suspended*: signed out everywhere and refused at log-in with a message to check their email.
  - *Deleted*: personal data removed; orders kept without the name or email, for tax.

## The players at a glance

| Player | Who they are | How they get the role | Main responsibilities | Where they work |
| --- | --- | --- | --- | --- |
| Guest | Anyone on the site who is not logged in | — | Find a course worth taking | Home, Explore, search, course pages, free preview pages, certificate verification |
| Learner | Anyone with an account | Sign up (email, Google, LinkedIn or GitHub) | Keep their account accurate and secure; pay for what they take; learn honestly | My learning, the course player, Purchases, Account |
| Instructor | A learner who builds and teaches courses | Applies at Teach on Qademy: accepts the Instructor Terms and gives payout details (FR-INS-001); or a super admin or support admin ticks Instructor | Build accurate, original, complete courses; submit them for review; fix what review sends back; keep published courses current; keep payout details correct; give true identity and tax details | Teach on Qademy (`/instructor`), the course builder, Payout details, Identity and tax details |
| Content moderator | Staff who look after course quality | Given by a super admin | Review every submitted course before it is published; keep the catalog's categories tidy; unpublish courses that break the rules | Admin › Course review, Admin › Courses and instructors, Admin › Reported content, Admin › Site content |
| Support admin | Staff who look after accounts | Given by a super admin | Help people with their accounts; suspend, reactivate or delete accounts with a reason; make people instructors | Admin › Users |
| Finance admin | Staff who look after money | Given by a super admin | Check instructors’ identity and tax details before their first payout; set the revenue share, the price tiers and regional prices; the monthly payouts and every transaction; platform coupons and sales; subscriptions; the affiliate program | Admin › Instructor verification, Admin › Revenue share, Admin › Affiliates, Admin › Price tiers, Admin › Regional prices, Admin › Payouts, Admin › Transactions, Admin › Coupons and sales, Admin › Subscriptions |
| Super admin | Staff in charge of the platform | Given by another super admin (the first one is seeded) | Everything the other staff do, plus staff accounts, staff roles and the audit log | Every admin screen; logging in opens Admin |
| Company manager | Whoever buys seats for a company’s employees (FR-PAY-012) | Sets up a company at Qademy Business; not a role of its own, and one person for each company | Buy seats, invite people, give them courses and follow their progress | Qademy Business, Buy seats, Purchases |
| Subscriber | A learner who paid for a month or a year of the subscription (FR-PAY-008, FR-PAY-009) | Subscribes at `/subscribe`; not a role of its own | As a learner | Subscribe, My learning |
| Gift buyer | Anyone with an account who buys a course for someone else (FR-PAY-010) | Chooses Buy as a gift on a course’s page; not a role of its own | Give the right email address | The course page, Gifts, Purchases |
| Affiliate | Anyone with an account, not staff, who shares links to Qademy for a commission (FR-PAY-011) | Joins at `/affiliate` by accepting the Affiliate Terms, with a verified email; not a role of its own | Say next to a link that they earn from it; no spam or misleading claims; keep payout and tax details correct | Affiliate program, Earnings, Payout details, Identity and tax details |

## What each role can do (built)

✅ = allowed. — = not allowed. Some ✅ entries carry a condition, given in the cell or in a note under the table. Staff are learners too, so each staff column also has everything in the Learner column.

| Action | Guest | Learner | Instructor | Content moderator | Support admin | Finance admin | Super admin |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Browse, search and open course pages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open a course's free preview pages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Check a certificate on its public page | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Use the site in English or Hindi | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Take skill and placement tests, and see career tracks | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Enrol, buy courses (one, or a cart in one payment), learn in the player, earn certificates | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| See Purchases and download invoices | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Subscribe for a month or a year, and cancel | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Buy a course as a gift, and accept one | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Buy seats for a company, invite people and see their progress in its courses | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Join a company’s team from an invitation, and leave it | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Edit profile, download own data | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Choose the languages they learn in | ✅ (kept on the device) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Set own time zone for dates, times and emails | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Choose the currency shown beside rupee prices | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Choose which optional cookies Qademy may use | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| See every category, learning path and course on the sitemap page | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| See own notifications (the bell and the Notifications page), mark them read, delete one or all | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Get learning reminders after a week away, and turn them off | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Set a weekly learning goal, and get or turn off its reminders | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| See own streak, points and badges, and join or leave the weekly leaderboard | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Follow learning paths, and earn a combined certificate for each one completed | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Start and join study groups in the courses they are enrolled in | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Keep notes and bookmarks at video times in courses they’re enrolled in | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read and search a lesson video’s transcript, and play from a line | ✅ (free preview pages) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Watch a lesson video with subtitles in a language it has them in, and find courses by it | ✅ (free preview pages) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ask the AI tutor, read lecture summaries and practise in courses they’re enrolled in | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Join live classes of their courses, and webinars | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Take proctored exams and hands-on labs in courses they’re enrolled in | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Keep the last skill test result, and tick off projects and interview questions of a career track | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Use the mobile app, keep lectures on the phone and get push notifications | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Keep a wishlist of courses | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| See courses recommended to them, with why | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Archive courses in My learning, and move them back | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Share own certificate on LinkedIn | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Turn on two-step sign-in (a code by email after the password) | — | ✅ | ✅ | Must | Must | Must | Must |
| Turn off own two-step sign-in | — | ✅ | ✅ | — | — | — | — |
| Turn off someone's two-step sign-in when they are locked out | — | — | — | — | Learners and instructors only | — | ✅ |
| Delete own account | — | ✅ | Only while teaching no course | — | — | — | — |
| Apply to teach (Instructor Terms and payout details) | — | With a verified email | — | ✅ | ✅ | ✅ | ✅ |
| See and change own payout details | — | — | ✅ | — | — | — | — |
| See own dashboard: enrolments, earnings and ratings per course and period | — | — | ✅ | — | — | — | — |
| See own analytics: completion, where learners stop, quiz results | — | — | ✅ | — | — | — | — |
| See the admin dashboard: new users, active learners, enrolments, reviews, top courses | — | — | — | ✅ | ✅ | ✅ | ✅ |
| See revenue on the admin dashboard | — | — | — | — | — | ✅ | ✅ |
| See own earnings and payouts, download statements | — | — | ✅ | — | — | — | — |
| Join the affiliate program, share links and earn a commission; see own commissions, give payout and tax details | — | With a verified email | With a verified email | — | — | — | — |
| Choose for own courses: in the subscription, in platform-wide sales | — | — | ✅ | — | — | — | — |
| Send announcements to the learners of own courses, and delete them | — | — | ✅ | — | — | — | — |
| Start, read, write in and manage study groups in own courses | — | — | ✅ | — | — | — | — |
| Reply publicly to reviews of own courses, change or delete the reply | — | — | ✅ | — | — | — | — |
| Give own identity and tax details (PAN, GSTIN, PAN card) | — | — | ✅ | — | — | — | — |
| Build courses, submit them for review | — | — | ✅ | — | — | — | — |
| Have captions, summaries, practice questions and flashcards made for own courses, and correct them | — | — | ✅ | — | — | — | — |
| Plan live classes and webinars for own published courses | — | — | ✅ | — | — | — | — |
| Review the proctored exams of own courses | — | — | ✅ | — | — | — | — |
| Change a published course (as a new version, reviewed) | — | — | Own courses | — | — | — | — |
| See a course’s versions and compare any two | — | — | Own courses | ✅ | — | — | ✅ |
| Review courses against the quality checklist: approve, or send back with a reason | — | — | — | ✅ | — | — | ✅ |
| Add categories and subcategories while approving | — | — | — | ✅ | — | — | ✅ |
| Add, rename, move and reorder categories | — | — | — | ✅ | — | — | ✅ |
| Change the home page’s banners and featured courses, and landing pages for search engines | — | — | — | ✅ | — | — | ✅ |
| Make, change, publish and delete learning paths | — | — | — | ✅ | — | — | ✅ |
| Write, publish and delete skill tests and career tracks | — | — | — | ✅ | — | — | ✅ |
| Assign a course to an instructor | — | — | — | ✅ | — | — | ✅ |
| Edit and publish a course directly, without its instructor | — | — | — | Courses they don't teach | — | — | Courses they don't teach |
| Unpublish, publish again, delete an unused unpublished course | — | — | — | ✅ | — | — | ✅ |
| Report a review, an instructor's reply, a question, an answer, a study group or a message in one as inappropriate | — | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Hide, restore, remove or keep reported reviews, replies, questions, answers, study groups and their messages | — | — | — | ✅ | — | — | ✅ |
| Find and view accounts | — | — | — | — | ✅ | — | ✅ |
| Suspend, reactivate or delete an account (one or in bulk) | — | — | — | — | Learners and instructors | — | ✅ |
| Edit an account's name and email; give or take away Instructor | — | — | — | — | Learners and instructors | — | ✅ |
| Write newsletters, choose who gets them, and send them | — | — | — | — | ✅ | — | ✅ |
| Give or take away staff roles | — | — | — | — | — | — | ✅ |
| Verify instructors: see the full PAN and the PAN card, approve or send back | — | — | — | — | — | ✅ | ✅ |
| Set the revenue share, for everyone or one instructor; see how sales were split | — | — | — | — | — | Not their own | Not their own |
| Add or remove the price tiers courses choose from | — | — | — | — | — | ✅ | ✅ |
| Set lower prices for learners in chosen countries | — | — | — | — | — | ✅ | ✅ |
| See every transaction, download them as CSV | — | — | — | — | — | ✅ | ✅ |
| Make platform coupons and set up sales; end them early | — | — | — | — | — | ✅ | ✅ |
| Set the subscription prices and the instructors’ share; put subscriptions on sale, and choose for Qademy’s own courses | — | — | — | — | — | ✅ | ✅ |
| Set the payout rules (minimum, TDS, payout day); start a month's payout run | — | — | — | — | — | ✅ | ✅ |
| Hold or release a payout or an instructor's payouts; pay an instructor now | — | — | — | — | — | Not their own | Not their own |
| Set the affiliate program’s rules; suspend an affiliate’s links | — | — | — | — | — | Not their own links | Not their own links |
| Browse and export the audit log | — | — | — | — | — | — | ✅ |
| See the state of the system (NFR-016) | — | — | — | — | — | — | ✅ |

Notes:
- **Staff deleting their own account:** they can't do it themselves; they ask support.
- **Acting on themselves:** no one can suspend, delete or change the roles of their own account from Admin › Users. They change it from their own account settings.
- **Two-step sign-in for staff:** every staff account must turn it on and can't turn it off; until it is on, the admin screens send them to turn it on. When someone is locked out (no email, no backup code), support turns it off for learners and instructors after checking who they are, and only a super admin does so for staff.

## Responsibilities in detail

### Guest

- **Responsible for:** nothing on the platform. A guest is someone deciding whether to learn here.
- **Can do now:**
  - see the home page, with its trending, best-selling and new courses and the biggest categories (FR-DSC-007), the Explore menu and the categories;
  - search the catalog, which finds courses despite typos and searches descriptions and syllabus too;
  - filter it by topic, level, price, rating, study time and language, and sort it by relevance, rating or price;
  - open course pages (outcomes, syllabus, requirements, instructor, price, rating and reviews);
  - try a course's free preview pages;
  - choose the languages they learn in (from the globe in the header or footer), kept on their device: the catalog and search start with courses in those languages;
  - check a certificate on its public verification page;
  - use the site in English or Hindi, chosen in the footer (FR-ADV-008);
  - take skill and placement tests and see career tracks, without an account (FR-ADV-006, FR-ADV-007);
  - sign up or log in.

### Learner

- **Responsible for:**
  - giving true account details and keeping their password safe;
  - paying for the courses they take;
  - not sharing paid content;
  - doing their own quizzes and work.
- **Can do now:**
  - **Account:**
    - sign up with email (a 6-digit code confirms the address) or with Google, LinkedIn or GitHub;
    - log in, log out, and reset a forgotten password;
    - edit their profile (photo, name, headline, bio, interests);
    - download their data;
    - delete their account;
    - choose which optional emails and Qademy notifications they get, and unsubscribe from marketing emails in one click;
    - see their notifications under the bell in the header, with how many are unread, and on the Notifications page (`/notifications`): open one, which takes them where it leads and marks it read, mark one or all of them read, or delete one or, after a confirm step, all; read ones are deleted after 90 days (FR-NOT-003);
    - set their time zone, which every date and time on Qademy and in its emails uses (tax invoices and certificates stay in India time), with their device's time zone offered;
    - see about how much courses cost in their own currency beside the rupee price, and choose the currency in Account or from the footer; they always pay in rupees (FR-PAY-003);
    - choose the languages they learn in, which the catalog and search start with;
    - turn on two-step sign-in, so a 6-digit code emailed to them is needed after the password (or Google, LinkedIn or GitHub), with 10 one-time backup codes for when they can't reach their email; and turn it off again.
  - **Buying:**
    - put paid courses in a cart and buy them in one payment, or buy one straight from its page, by UPI, card, net banking or wallet through Razorpay;
    - apply one coupon code to a purchase, on the course page or in the cart, or open an instructor's coupon link; a coupon that can't be used says why (FR-PAY-005);
    - get a receipt and a GST tax invoice by email;
    - download invoices from Purchases.
    - subscribe for a month or a year (`/subscribe`), which opens every course in the subscription; be reminded before it ends, as it never renews by itself; cancel at any time and keep the courses open until the paid period ends; their progress is kept, and a course they buy stays theirs (FR-PAY-008, FR-PAY-009).
    - buy a paid course as a gift (Buy as a gift on its page): give an email address, and a name and a message if they like, and Qademy emails a private link once it is paid; at Gifts (`/gifts`) see whether it was accepted, and until then send it again or to a corrected address, up to five emails in all; accept a gift from its link and keep the course (FR-PAY-010).
    - buy seats for a company at Qademy Business (`/business`): give its name, GSTIN and address, choose courses and how many people each is for, and pay once; invite people by email, give them courses, take back a seat whose course wasn’t started, and see and download their progress; or join a company’s team from an invitation, which says what the company will see, and leave it at any time (FR-PAY-012).
    - join the affiliate program (`/affiliate`): accept the Affiliate Terms, copy links to courses, and earn 10% of what is paid, without GST, for courses bought within 30 days of following one; see clicks, sales and commission, never who bought; give payout and tax details, and be paid with the monthly payouts, less 2% TDS (FR-PAY-011).
  - **Teaching:** apply to teach (Instructor Terms and payout details) once their email address is verified.
  - **Learning:**
    - enrol in free courses;
    - learn in the course player: reading pages, code pages that run in the browser, videos (speed, quality, captions, full screen) and quizzes, which Qademy marks when they are handed in, showing the right answers and explanations afterwards (FR-LRN-007);
    - download the files attached to a page;
    - pick up where they left off from My learning;
    - get an email reminder to pick up where they left off when they haven’t learned for 7 days in an unfinished course, and one last one after 30 days; turn these off with Learning reminders in Account › Notifications or from the email (FR-NOT-004);
    - set a weekly learning goal of 1 to 7 days in My learning, see the days they learned this week, and get a reminder at most once a week, by email and on Qademy, while they can still reach it; change or remove the goal at any time, and turn the reminders off with Weekly goal reminders in Account › Notifications (FR-DSH-004);
    - see their streak of days learned in a row, their points and their badges on the Achievements page (`/achievements`), with a notification on Qademy for each new badge unless they turn it off; join the weekly leaderboard, where others who joined see their first name, last initial and points this week, and leave it at any time (FR-COM-005);
    - follow learning paths (`/paths`): complete every course of a path, in any order, and get one combined certificate by email, besides each course’s own (FR-CRT-004);
    - start a study group in a course they are enrolled in, or join one (at most 3 in a course): keep to a plan with a start and a finish day if they like, write to the others, see how far each has come, and leave when they want; report a group or a message; the organiser edits the group, removes people or deletes it (FR-COM-004);
    - keep their own notes and bookmarks in a course with the Notes button beside the player, each at a time in the page’s video, play the video from a note’s time, and download their notes (FR-LRN-009);
    - read the transcript of a lesson video that has captions beside the player, search it, and play the video from a line (FR-LRN-010);
    - watch lesson videos with subtitles in a language they choose, which Qademy remembers, and find courses by their subtitles (FR-ADV-008);
    - archive courses in My learning to take them out of the list, and see them under Archived, with their progress and certificates kept, to move back (FR-DSH-005);
    - save courses to their wishlist with the heart on a course card or on the course page, and see them on the Wishlist page (`/wishlist`), newest first, to add to the cart, enrol or remove; a course leaves it when they enrol or buy it (FR-DSC-006);
    - see courses recommended to them on the home page and in My learning, each with why, from the interests on their profile, the courses they take or saved, and what other learners take (FR-DSC-008);
    - rate a course they are enrolled in (1 to 5 stars) and review it, and change or delete their review; read the instructor's reply under a review, and are told when the instructor replies to theirs (FR-INS-014);
    - ask questions on a page of a course they are enrolled in (Q&A beside the player), answer other learners' questions and upvote helpful ones, and change or delete what they wrote; report a review, an instructor's reply, a question or an answer as inappropriate, with a reason (FR-COM-006); they are told of each answer to their questions, and when the instructor accepts one of their answers (FR-COM-001, FR-INS-013);
    - get the announcements the instructor of a course they are enrolled in sends, on Qademy and by email as they choose ("Announcements from your courses" on the Account page), and read them on the course page, newest first (FR-COM-003);
    - solve labs with checks: Check runs their program for each check and says what passed, and the page completes when all pass (FR-LRN-011);
    - ask the AI tutor beside the player about the course, up to 40 questions in 24 hours; it answers from the course’s own text and subtitles and says where (FR-ADV-001, partly built);
    - read a lecture’s summary under its video, and practise with questions and flashcards the instructor approved (FR-ADV-002, FR-ADV-003, partly built);
    - join live classes of their courses, and webinars they take a place in, from 10 minutes before; be reminded an hour before; watch the recording afterwards (FR-ADV-004, partly built);
    - take proctored exams, after agreeing to the camera: a photo is taken every 30 seconds, leaving three times hands the exam in, and a pass counts once the instructor accepts it; the photos are deleted (FR-ADV-005);
    - solve hands-on labs: write browser tests for a small web app, in the browser, until they pass and find every planted bug (FR-ADV-009);
    - take skill and placement tests (`/skill-tests`) and see their level, what to work on and courses to start with (FR-ADV-006);
    - follow a career track (`/career-tracks`): its learning paths, projects and interview questions, ticking off what they have done (FR-ADV-007);
    - use the mobile app: learn, keep lectures on the phone to watch without a connection, and get push notifications (NFR-014, FR-LRN-012, FR-NOT-006, partly built);
    - use the site in English or Hindi, chosen in the footer or Account › Preferences (FR-ADV-008);
    - hand in work for an assignment page (a written answer, a link or files, as it asks) with the Assignment button beside the player, change it until it is graded, and hand it in again if the instructor sends it back; see the grade and feedback, and are told of them; a pass completes the page (FR-LRN-008);
    - grade other learners' work, without names, for an assignment graded by peers, once they have handed in their own (FR-LRN-008);
    - get a PDF certificate with a public verification link when they finish a course, and add it to their LinkedIn profile or share it in a LinkedIn post from its page (FR-CRT-003).

### Instructor

- **Responsible for:**
  - the content of their courses: accurate, original, legal to sell and complete;
  - submitting each course and each change for review;
  - fixing what a moderator sends back;
  - reviewing a course that was unpublished and resubmitting it;
  - choosing a fair price;
  - keeping their payout details correct.
- **Can do now:**
  - **Becoming an instructor** (Teach on Qademy › Apply to teach):
    - accept the Instructor Terms (`/instructor/terms`, versioned);
    - give payout details: an Indian bank account (name, account number typed twice, IFSC) or a UPI ID;
    - the account becomes an instructor account at once, with a welcome email.
  - **Payout details** (`/instructor/payout`): see where payouts go (masked, such as "Bank account ••••6543 (HDFC0001234)") and change them; each change is emailed. Someone an admin made an instructor is asked here to accept the terms and add details. It also shows their share of each sale, and they are emailed when an admin changes it for them (FR-PAY-007).
  - **Q&A:** answer learners' questions in the Q&A panel of their course's player, marked Instructor, and upvote helpful answers (FR-COM-001); in Instructor › Q&A (/instructor/questions) find the questions on all their courses, those waiting for them first, answer them and mark one answer to each as the accepted one, shown first; they are told of each new question (FR-INS-013).
  - **Coupons** (`/instructor/coupons`): make coupon codes for their published paid courses, with a percentage or an amount off, a last day and a usage limit; see each one's uses, share its link and end it early. Sales with their coupons earn the instructor-coupon share (FR-INS-011, FR-PAY-007).
  - **Subscriptions and sales** (`/instructor/programs`): choose for each published paid course whether subscribers can open it and whether platform-wide sales may lower its price; both start off and can be changed at any time. Each month, a share of the subscription income is split between courses by the days subscribers learned in them, and shows under Earnings and in the statement (FR-INS-012, FR-PAY-008).
  - **Announcements** (`/instructor/announcements`): choose one of their courses and send an announcement, a title and a plain-text message, to every learner enrolled in it, on Qademy and by email (as each learner chooses); up to 3 per course in any 7 days, deleted ones counted. See those sent, with how many learners each went to, read a long one in full, and delete one, which takes it off the course page; announcements can't be edited (FR-INS-015).
  - **Study groups** (from each course in Teach on Qademy): start a group, or a cohort with a start and a finish day; read and write in any group of their courses, edit it, remove people or delete it. (FR-COM-004)
  - **Reviews** (`/instructor/reviews`): read the reviews of their published courses, those without a reply first, with how many are left, and reply to one publicly; the reply shows under the review on the course page with their name, and the learner is told. Change it (marked edited) or delete it, here or on the course page. A reply a moderator hid shows them why, and can only be deleted (FR-INS-014).
  - **Assignments** (`/instructor/submissions`): see the work learners hand in for their courses' assignments, to grade first; grade it with points and written feedback, change a grade, or send it back saying what to change; they are told when work is handed in (FR-INS-016).
  - **Live classes** (`/instructor/live`): plan a class for the learners of a published course, or a webinar for anyone with an account, in Zoom or at a meeting link of their own; move or cancel it, start it, and add its recording to the course (FR-ADV-004, partly built).
  - **Proctored exams** (`/instructor/exams`): see the exams waiting for them, with the camera photos and what happened, and accept a pass or refuse it with a reason the learner is told (FR-ADV-005).
  - **AI study help** (from each course in Teach on Qademy): have AI write lecture summaries, practice questions and flashcards; change, approve or refuse them. Learners see questions and flashcards only once they are approved (FR-ADV-002, FR-ADV-003, partly built).
  - **Dashboard** (`/instructor/dashboard`): see enrolments, earnings and new reviews with their average rating, for the last 7, 30 or 90 days, 12 months, all time or chosen dates; as totals, charts per day or month, a table, and per course; narrow it to one course (FR-INS-017).
  - **Analytics** (`/instructor/analytics`): for the learners who enrolled in a period, each course's completion rate, average progress and active learners; for one course, how many reached and completed each page, with the biggest drops marked, and each quiz's pass rate, first and best scores and hardest questions (FR-INS-018).
  - **Earnings** (`/instructor/earnings`): see the pending balance, what was earned and paid out, every sale (never who bought) and every payout; download a statement for each month as a PDF or CSV file (FR-INS-019). It says when the next payout is: on the 15th, Qademy pays what they earned up to the end of the month before, once it is at least ₹1,000, less 0.1% TDS; they are emailed when a payout is sent, held or refused (FR-INS-020, FR-NOT-002).
  - **Building courses:**
    - create course drafts in the course builder: modules and pages (reading, code with a live editor, labs with up to 10 automatic checks of the learner's code (FR-LRN-011), quizzes with multiple choice, true or false and fill in the blank, a pass mark and an optional time limit, assignments with points, a pass mark, what to hand in, a grading guide and grading by the instructor or by other learners (FR-INS-007), lesson videos by link or uploaded);
    - upload a video of up to 4 GB to a reading page; Qademy converts it to 360p, 720p and 1080p and the builder shows its progress (FR-INS-003);
    - upload subtitles for a lesson video, one .vtt or .srt file for each of up to 20 languages, and download, replace or remove them (FR-ADV-008);
    - have captions made automatically for an uploaded video, and correct them before adding them to the lesson (FR-INS-008);
    - translate a course’s title, subtitle and description into Hindi (FR-ADV-008);
    - build hands-on labs: a small web app, with copies that have a bug each for the learners’ tests to find, and try the lab in the builder (FR-ADV-009);
    - make a quiz with a time limit a proctored exam (FR-ADV-005);
    - insert a Markdown, Word (.docx) or PDF file into a page, converted to the page's formatting; diagrams written as Mermaid code show as pictures (FR-INS-004);
    - attach files for learners to download (FR-LRN-005);
    - mark free preview pages;
    - fill in the course details and choose the price: Free or one of Qademy's price tiers (FR-INS-010);
    - propose a new category or subcategory.
  - **Review:**
    - submit a course for review, withdraw it, or delete a draft;
    - see each course grouped by stage (being built, waiting for review, sent back, published);
    - see the moderator's note when a course comes back;
    - get an email and a Qademy notification when a course is published or sent back, and when a learner reviews one of their courses (FR-NOT-002).
  - **Published courses:**
    - change a published course: the change is a new version, reviewed before it goes live;
    - see a course’s versions and compare any two: the details and price, outcomes, curriculum and page text that changed (FR-INS-009);
    - get back a course an admin unpublished, with the reason, to check and resubmit.
- **Limits:**
  - A course needs at least one page before it can be submitted.
  - The Instructor role can't be taken away, and the account can't be deleted, while they teach a published course. Their courses are handed on first.

### Content moderator

- **Responsible for:**
  - the quality of the catalog: every course is reviewed before learners see it;
  - each course sits in the right category;
  - a course that breaks the rules is taken down, with the reason given to its instructor;
  - reviews, instructors' replies, questions and answers people report (FR-ADM-005).
- **Can do now:**
  - **Dashboard** (Admin › Dashboard, `/admin/dashboard`): new users, active learners, enrolments, new reviews with their average rating, and the top 10 courses for a period they choose, as totals, a chart per day or month and a table; without the money, which is for finance and super admins (FR-ADM-008).
  - **Review** (Admin › Course review):
    - see courses grouped as under review, awaiting review, awaiting the instructor and published;
    - open a submitted course in the player;
    - go through the quality checklist, which is kept as they work (FR-ADM-004);
    - approve it into a subcategory once every point is OK, adding a new category or subcategory if needed;
    - or send it back with what to change on each point.
  - **Courses** (Admin › Courses and instructors):
    - see every course with its instructor, status, learners and orders;
    - assign a course to another instructor;
    - open a course’s versions and compare any two, or a version with a change waiting for review (FR-INS-009);
    - edit a course they don't teach in the course builder and publish it, with a note to its instructor (FR-ADM-003);
    - unpublish a course with a reason (enrolled learners keep it);
    - publish it again;
    - delete an unpublished course nobody enrolled in or bought (its files are archived).
  - **Categories** (Admin › Categories):
    - add, rename and reorder categories and subcategories;
    - collapse and expand each category, or all at once, to find their way in the list;
    - move a subcategory under another category (FR-ADM-002).
  - **Site content** (Admin › Site content, FR-ADM-010):
    - add, change, reorder, hide and delete the home page's banners (at most 8; one always shows);
    - choose the home page's featured courses and their order (at most 10);
    - write landing pages for search engines at `/topics/<address>`, preview them, publish them and take them down.
  - **Learning paths** (Admin › Learning paths, FR-CRT-004): group 2 to 20 courses in order, with a title, summary and text; preview a path, publish it, change it or delete it. Certificates already earned stay valid.
  - **Skill tests** (Admin › Skill tests, FR-ADV-006): write a skill or placement test: its questions by topic, and levels with advice and up to three courses; preview, publish, change or delete it.
  - **Career tracks** (Admin › Career tracks, FR-ADV-007): join learning paths, projects, interview questions with answers and a placement test for a job role; preview, publish, change or delete it.
  - **Reported content** (Admin › Reported content):
    - see the reported reviews, instructors' replies, questions, answers, study groups and their messages, most reported first, with the reasons and details, never who reported them;
    - hide one (out of sight, and a review out of the course's rating), and restore it later;
    - remove one for good (a question with its answers), or keep it and dismiss the reports;
    - the author is told what was done and the reason chosen, with an optional note; each action is audit-logged.
- **Cannot:** manage accounts, change roles, or see the audit log.

### Support admin

- **Responsible for:**
  - helping learners and instructors with their accounts;
  - acting on abuse or fraud by suspending or deleting accounts, always with a reason the person is told;
  - making people instructors when Qademy agrees they can teach.
- **Can do now** (Admin › Users, and Admin › Dashboard):
  - search accounts by name, email or account id, and filter them by status and role;
  - open an account to see its roles, sign-in methods, last log-in, devices, enrolments, certificates, orders, amount paid, courses taught and history.
  - **Suspend:**
    - needs a reason of at least 10 characters, which is emailed to the person;
    - signs them out everywhere and blocks log-in.
  - **Reactivate:** lets them back in.
  - **Delete:**
    - needs a reason and typing DELETE to confirm;
    - removes the personal data;
    - keeps orders anonymously;
    - is refused while the person teaches a course.
  - **Edit:**
    - change the name and email (the new email is unverified unless marked verified, and both addresses are told);
    - give or take away the Instructor role.
  - **Bulk:** tick up to 100 accounts and suspend, reactivate or delete them together; each one is checked as if done alone.
  - **Teaching:** see whether an instructor accepted the Instructor Terms (and which version) and where payouts go, masked.
  - **Turn off two-step sign-in** for a learner or instructor who can reach neither their email nor a backup code, after checking who they are: needs a reason of at least 10 characters, kept in the audit log and emailed to the person.
  - **Newsletters** (Admin › Newsletters, FR-NOT-005): write one with a subject, text and an optional button; choose who gets it, by group, subject and country, and see how many people that is; send themselves a test; send it, after a confirm step; stop one being sent; copy one already sent. Only people who asked for offers and news get them.
  - **Dashboard** (Admin › Dashboard, `/admin/dashboard`): new users, active learners, enrolments, new reviews with their average rating, and the top 10 courses for a period they choose, as totals, a chart per day or month and a table; without the money, which is for finance and super admins (FR-ADM-008).
- **Cannot:**
  - act on staff accounts or their own account;
  - give staff roles;
  - review courses;
  - see the audit log.

### Finance admin

- **Responsible for:**
  - checking instructors' identity and tax details before their first payout (FR-ADM-009);
  - the revenue share: how each sale is split between instructors and Qademy (FR-PAY-007);
  - the price tiers a paid course chooses from (FR-INS-010);
  - the lower prices for chosen countries (FR-PAY-013);
  - paying instructors every month, and every transaction (FR-INS-020, FR-ADM-006);
  - platform coupons and timed sales, which Qademy pays for (FR-ADM-007);
  - the subscription: its prices, the instructors' share and whether it is on sale (FR-PAY-008).
- **Can do now:**
  - open Admin › Dashboard (`/admin/dashboard`): new users, active learners, enrolments, new reviews and the top courses for a period, with the money: revenue (what learners paid, with the GST), Qademy's share, refunds, and each top course's sales and revenue (FR-ADM-008);
  - open Admin › Instructor verification: the details waiting (oldest first), verified and sent back, each with the masked PAN, the PAN check's result and a flag when the same PAN is on another account;
  - open one instructor's details: the full PAN and GSTIN beside their PAN card (opening them is audit-logged);
  - approve them (with a note when the PAN is registered to another name or wasn't checked; never a PAN not in the register), or send them back with a reason the instructor is emailed;
  - not decide on their own details;
  - open Admin › Revenue share: set the instructors' share of standard, instructor-coupon and affiliate sales, agree another standard share with one instructor (who is emailed; not with themselves), and see how the latest sales were split;
  - open Admin › Affiliates (FR-PAY-011): set the commission, how many days a link counts and the TDS on commission; see what each affiliate sold and earned; suspend an affiliate’s links with a reason they are told, and let them count again; never their own;
  - open Admin › Price tiers: add a tier (whole rupees from ₹100 to ₹1,00,000) or remove one, see each tier's courses and the courses not on a tier; a course on a removed tier keeps its price until it is next changed;
  - open Admin › Regional prices (FR-PAY-013): group countries in regions and give each region a lower price for any price tier, or lower every tier by a percentage; learners who signed up in those countries pay it, in rupees, unless they are seen visiting from another country; India always pays the usual prices, and changing or removing a region changes nothing already sold;
  - open Admin › Subscriptions and set up subscriptions: the monthly and annual prices, the instructors’ share, and whether they are on sale; see the subscribers and how each month’s income was split; choose which of Qademy’s own courses are in the subscription and in sales (FR-PAY-008, FR-INS-012);
  - open Admin › Payouts: what is owed, being sent, on hold and paid (with TDS); each instructor with what they are owed and why the next run wouldn't pay them; every payout; each run and who it didn't pay;
  - set the minimum payout, the TDS rate and the payout day; start a month's run once the month is over (it also starts by itself on the payout day in production);
  - hold a payout not yet sent, or all of an instructor's, with a reason the instructor isn't told; release it to send it; pay an instructor everything owed now; never their own;
  - open Admin › Transactions: every order with its buyer, courses, payment and split, filtered by status, search and dates, with totals, and download them as CSV;
  - open Admin › Coupons and sales: make a platform coupon for every paid course, with a percentage or an amount off, a last day and a usage limit; set up a sale with a name, a percentage off, its first and last day (India time, at most 90 days) and all courses in sales or those in chosen categories; see each one's state, a sale's courses sold and a coupon's uses; end either early. A course gets the lower of its sale and coupon prices, never both, and the instructor's share is of the full price.
- **Cannot:** review courses, manage accounts or see the audit log.

### Super admin

- **Responsible for:**
  - the platform as a whole;
  - who is staff and what each staff member may do;
  - looking into what happened through the audit log.
- **Can do now:**
  - everything content moderators, support admins and finance admins can do;
  - land on the Admin page after logging in, with every option on it, and open it from Admin in the account menu;
  - act on staff accounts;
  - give or take away the staff roles (super admin, content moderator, finance, support), after a confirm step;
  - browse the whole audit log (Admin › Audit log): filter it by action, who did it, what it was done to and a date range; open an entry to see the reason and the values before and after; download the entries as CSV (up to 5000).
  - see how Qademy is doing (Admin › System, NFR-016): whether every part works, requests and answer times, background jobs and the last backup, and what needs attention.

### Company manager

- **Responsible for:** their company's seats and the people who have them (FR-PAY-012).
- **Can do now**, at Qademy Business (`/business`):
  - set up a company and change its name, GSTIN and address, which its next invoices use;
  - buy seats, each one course for one person: up to 500 in each of up to 20 courses, at most ₹5,00,000 in one payment;
  - invite up to 50 people at a time, each with chosen courses, and send an invitation again (five emails for each);
  - give someone another course, and take back a seat whose course wasn't started;
  - remove someone: courses they started stay theirs and use up the seat, and their progress is no longer shown;
  - see who started and finished each course and how far they are, and download it as CSV.
- **Cannot:** see anything else their people do on Qademy, the address of their account, or progress in courses they had already; see or change another company.
- **Not a role on the account:** it is whoever set the company up. The BUSINESS_ADMIN role in the database isn't used.

## Systems that act on the site

| System | What it is responsible for |
| --- | --- |
| Qademy API (`apps/api`) | Enforces every rule above. Each request is checked against the signed-in account's roles, whatever the screen shows. Writes the audit log. |
| Background worker (`apps/worker`) | Converts uploaded videos to HLS at 360p, 720p and 1080p with ffmpeg, recording progress for the course builder (FR-INS-003). Sends every email from a queue: sign-up code, welcome, password reset and change, receipt and invoice, certificate, and account suspended, reactivated, updated or closed. Makes captions with Whisper on Qademy’s own server (FR-INS-008), the video file the mobile app keeps (FR-LRN-012) and, with the Claude API, summaries and practice; brings Zoom’s recordings into the course; sends push notifications; and deletes exam photos 30 days after the review, or 90 days after the exam at most. |
| Razorpay | Takes payments (UPI, cards, net banking, wallets). Qademy never sees card details. A payment counts only with a valid Razorpay signature. With RazorpayX, it also holds instructors' bank accounts and UPI IDs: Qademy keeps only its token and a masked label. |
| Google, LinkedIn, GitHub | Confirm who someone is when they sign up or log in with that provider. |
| Search engine (Meilisearch) | Keeps the catalog searchable. |
| Video hosts | Host lesson videos. Qademy plays them; instructors can also upload videos to Qademy, which converts them itself (FR-INS-003). |
| Claude API (Anthropic) | Answers learners’ questions from the course’s own text and subtitles, and writes summaries and practice for the instructor to check (FR-ADV-001 to 003). It gets course text and the question, never who asks. Not yet tried with a real key. |
| Zoom | Holds live classes and webinars and records them (FR-ADV-004). Not yet tried with a real account. |
| Expo, Google and Apple | Deliver push notifications to the mobile app (FR-NOT-006). Not yet tried with real keys. |

## Safeguards between roles

- **A reason, every time:** suspending, deleting, unpublishing and sending a course back all need a reason, which the person is told. Editing a course directly needs a note of what was changed, which its instructor is told.
- **Everything is recorded:** every admin action on courses, categories and accounts is written to the audit log with who, when, the reason, and the values before and after. People deleting their own accounts are logged too.
- **Nobody acts on themselves:** an admin can't suspend, delete or change the roles of their own account from the admin screens, or set their own revenue share.
- **Staff are protected:** only super admins can change, suspend or delete a staff account, or give staff roles.
- **Teaching comes first:**
  - The Instructor role can't be removed, and the account can't be deleted, while the person teaches a course.
  - An unpublished course stays with the learners already enrolled.
- **Payout details stay with the payment partner:** Qademy never stores a full bank account number or UPI ID, not even in the audit log or emails; changing them emails the instructor.
- **Suspended means locked out:** sessions end at once, and the log-in page explains why. Someone with the wrong password is only told that it is wrong, so nobody learns which accounts are suspended.
- **AI proposes, people decide:** learners see practice questions and flashcards written by AI only once the instructor has approved them.
- **A person reviews every exam pass:** camera photos are seen by the course’s instructor, not judged by a program, and are deleted afterwards.

## Test accounts

The local test bed seeds one account for each role (learner, instructor, content moderator, super admin and support admin). Their emails and passwords are in `packages/db/src/test-fixtures.ts`.
