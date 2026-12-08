/**
 * Home page content.
 *
 * SAMPLE CONTENT: the courses, instructors, ratings, prices, reviews and partner names below are
 * placeholders so the layout can be built and reviewed. Replace them with real catalog data
 * (from the API) and real, permissioned reviews and partner logos before launch.
 */
import type { ThumbArt } from '@/components/home/course-thumb';

export interface Course {
  slug: string;
  title: string;
  instructor: string;
  rating: number;
  ratingCount: number;
  price: number;
  listPrice?: number;
  badge?: 'Bestseller' | 'New' | 'Highest rated';
  art: ThumbArt;
}

export interface LinkItem {
  label: string;
  href: string;
}

export interface LinkGroup {
  title: string;
  links: LinkItem[];
}

export const announcement = {
  text: 'New learner offer: courses from ₹449 this week.',
  linkLabel: 'Browse courses',
  href: '/courses',
};

export const heroSlides = [
  {
    title: 'Learn skills that move you forward',
    body: 'Practical video courses from working professionals. Learn at your pace, on any device, with lifetime access.',
    cta: { label: 'Explore courses', href: '/courses' },
    art: 'learn' as const,
  },
  {
    title: 'Earn a certificate for every course',
    body: 'Finish a course and get a verifiable certificate you can add to your CV and LinkedIn profile.',
    cta: { label: 'See how it works', href: '/courses' },
    art: 'certificate' as const,
  },
  {
    title: 'Teach what you know',
    body: 'Turn your expertise into a course. Qademy gives you the tools to record, publish and earn.',
    cta: { label: 'Become an instructor', href: '/instructor' },
    art: 'teach' as const,
  },
];

export const essentialSkills = {
  title: 'Learn essential career and life skills',
  body: 'Short, focused courses that build skills employers ask for, from your first line of code to leading a team.',
  categories: [
    { title: 'Generative AI', href: '/courses?category=ai', art: 'ai' as ThumbArt },
    { title: 'IT certifications', href: '/courses?category=it-certifications', art: 'cloud' as ThumbArt },
    { title: 'Data science', href: '/courses?category=data-science', art: 'data' as ThumbArt },
    { title: 'Leadership', href: '/courses?category=leadership', art: 'business' as ThumbArt },
  ],
};

const c = (
  slug: string,
  title: string,
  instructor: string,
  rating: number,
  ratingCount: number,
  price: number,
  listPrice: number | undefined,
  art: ThumbArt,
  badge?: Course['badge'],
): Course => ({ slug, title, instructor, rating, ratingCount, price, listPrice, art, badge });

export const courses = {
  python: c('python-everyday-automation', 'Python for Everyday Automation: Scripts That Save Hours', 'Priya Raman', 4.7, 12480, 499, 3199, 'code', 'Bestseller'),
  sql: c('data-analysis-sql-excel', 'Data Analysis with SQL and Excel: From Zero to Reports', 'Marcus Okafor', 4.6, 3925, 549, 2499, 'data'),
  js: c('modern-javascript-web-apps', 'Modern JavaScript: Build Real Web Apps', 'Arjun Mehta', 4.8, 842, 649, undefined, 'code', 'New'),
  genai: c('generative-ai-for-work', 'Generative AI at Work: Prompting, Tools and Workflows', 'Lena Fischer', 4.7, 6210, 499, 2999, 'ai', 'Bestseller'),
  aws: c('cloud-practitioner-prep', 'Cloud Practitioner Exam Prep: Pass on Your First Try', 'Rahul Iyer', 4.6, 9154, 599, 3499, 'cloud'),
  pm: c('project-management-essentials', 'Project Management Essentials: Plan, Run and Deliver', 'Sara Lindqvist', 4.5, 2310, 449, 2299, 'business'),
  ui: c('ui-design-figma', 'UI Design in Figma: From Wireframe to Prototype', 'Mei Tanaka', 4.7, 4187, 549, 2799, 'design', 'Highest rated'),
  ml: c('machine-learning-foundations', 'Machine Learning Foundations with Python', 'Dev Patel', 4.6, 5402, 649, 3199, 'data'),
  react: c('react-from-scratch', 'React from Scratch: Components, Hooks and State', 'Arjun Mehta', 4.7, 7311, 599, 2999, 'code', 'Bestseller'),
  security: c('cybersecurity-fundamentals', 'Cybersecurity Fundamentals for Beginners', 'Omar Haddad', 4.5, 1876, 499, 2499, 'cloud'),
  speaking: c('confident-public-speaking', 'Confident Public Speaking in 30 Days', 'Grace Mensah', 4.6, 3340, 449, 1999, 'business'),
  powerbi: c('power-bi-dashboards', 'Power BI Dashboards That People Actually Use', 'Marcus Okafor', 4.7, 2768, 549, 2699, 'data', 'New'),
};

export const trendingCourses: Course[] = [
  courses.genai, courses.python, courses.react, courses.aws, courses.ui, courses.sql, courses.ml, courses.powerbi,
];

export const skillTabs: { label: string; heading: string; courses: Course[] }[] = [
  { label: 'Data science', heading: 'Turn data into decisions', courses: [courses.sql, courses.ml, courses.powerbi, courses.python] },
  { label: 'Development', heading: 'Build software people use', courses: [courses.js, courses.react, courses.python, courses.genai] },
  { label: 'IT & cloud', heading: 'Get certified in cloud and security', courses: [courses.aws, courses.security, courses.python, courses.sql] },
  { label: 'Business', heading: 'Lead projects and teams', courses: [courses.pm, courses.speaking, courses.powerbi, courses.genai] },
  { label: 'Design', heading: 'Design clear, useful products', courses: [courses.ui, courses.js, courses.speaking, courses.pm] },
];

/** SAMPLE: replace with real partner logos (with permission) before launch. */
export const partners = ['Partner 1', 'Partner 2', 'Partner 3', 'Partner 4', 'Partner 5', 'Partner 6'];

/** SAMPLE reviews: replace with real, permissioned learner reviews before launch. */
export const testimonials = [
  { quote: 'The projects were close to my real job. By week three I had automated a report that used to take me a full afternoon.', name: 'Sample review', course: courses.python },
  { quote: 'Clear explanations and short lessons I could fit around work. The practice tests made the exam feel familiar.', name: 'Sample review', course: courses.aws },
  { quote: 'I finally understand how the pieces of a web app fit together, and I built something I could show in interviews.', name: 'Sample review', course: courses.react },
  { quote: 'Practical advice I used in a team meeting the very next day. The exercises were the best part.', name: 'Sample review', course: courses.speaking },
];

export const certifications = {
  title: 'Get certified and get ahead',
  body: 'Prepare for industry exams with focused courses and practice tests, and earn a Qademy certificate for every course you complete.',
  tracks: [
    { title: 'Cloud', detail: 'Cloud practitioner, architect and developer tracks', art: 'cloud' as ThumbArt },
    { title: 'Project management', detail: 'Plan, run and deliver with confidence', art: 'business' as ThumbArt },
    { title: 'Data and analytics', detail: 'SQL, dashboards and analysis skills', art: 'data' as ThumbArt },
  ],
};

export const popularSkills: LinkGroup[] = [
  { title: 'Development', links: ['Python', 'JavaScript', 'React', 'Web development', 'SQL'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Data and AI', links: ['Generative AI', 'Machine learning', 'Data analysis', 'Power BI', 'Excel'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'IT and cloud', links: ['Cloud computing', 'Cybersecurity', 'Networking', 'Linux', 'DevOps'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Business', links: ['Project management', 'Leadership', 'Public speaking', 'Marketing', 'Finance'].map((l) => ({ label: l, href: '/courses' })) },
];

export const aiBand = {
  title: 'Build AI skills you can use at work',
  body: 'Three guided paths, from your first prompt to building AI-powered tools.',
  paths: [
    { step: '01', title: 'AI basics', detail: 'Understand what AI tools can and cannot do, and use them safely.' },
    { step: '02', title: 'AI for your job', detail: 'Write, analyse and plan faster with prompts and workflows.' },
    { step: '03', title: 'Build with AI', detail: 'Use APIs and agents to automate real tasks.' },
  ],
  cta: { label: 'Explore AI courses', href: '/courses?category=ai' },
};

// ---------- Footer ----------

export const businessBand = {
  text: 'Teams use Qademy Business to build in-demand career skills.',
  linkLabel: 'Qademy Business',
  href: '#',
};

export const footerSkillGroups: LinkGroup[] = [
  { title: 'In-demand careers', links: ['Data scientist', 'Full stack web developer', 'Cloud engineer', 'Project manager', 'Game developer'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Web development', links: ['Web development', 'JavaScript', 'React', 'Angular', 'Java'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'IT certifications', links: ['Cloud practitioner', 'Cloud architect', 'Azure fundamentals', 'Kubernetes', 'Security+'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Leadership', links: ['Leadership', 'Management skills', 'Project management', 'Personal productivity', 'Emotional intelligence'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Certifications by skill', links: ['Cybersecurity', 'Project management', 'Cloud', 'Data analytics', 'HR management'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Data science', links: ['Data science', 'Python', 'Machine learning', 'Generative AI', 'Deep learning'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Communication', links: ['Communication skills', 'Presentation skills', 'Public speaking', 'Writing', 'PowerPoint'].map((l) => ({ label: l, href: '/courses' })) },
  { title: 'Business analytics', links: ['Microsoft Excel', 'SQL', 'Power BI', 'Data analysis', 'Business analysis'].map((l) => ({ label: l, href: '/courses' })) },
];

export const footerColumns: LinkGroup[] = [
  { title: 'About', links: [{ label: 'About us', href: '#' }, { label: 'Careers', href: '#' }, { label: 'Contact us', href: '#' }, { label: 'Blog', href: '#' }] },
  { title: 'Discover Qademy', links: [{ label: 'Get the app', href: '#' }, { label: 'Teach on Qademy', href: '/instructor' }, { label: 'Plans and pricing', href: '#' }, { label: 'Help and support', href: '#' }] },
  { title: 'Qademy for Business', links: [{ label: 'Qademy Business', href: '#' }] },
  { title: 'Legal and accessibility', links: [{ label: 'Accessibility statement', href: '#' }, { label: 'Privacy policy', href: '#' }, { label: 'Terms', href: '#' }, { label: 'Sitemap', href: '#' }] },
];
