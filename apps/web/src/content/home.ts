/**
 * Home page content.
 *
 * The course rows and skill tabs come from the catalog (FR-DSC-007: GET /api/catalog/home). The partner names below
 * are SAMPLE placeholders: replace them with real, permissioned partner logos before launch.
 */
import type { ThumbArt } from '@/components/home/course-thumb';

export interface LinkItem {
  label: string;
  href: string;
}

export interface LinkGroup {
  title: string;
  links: LinkItem[];
}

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

/** SAMPLE: replace with real partner logos (with permission) before launch. */
export const partners = ['Partner 1', 'Partner 2', 'Partner 3', 'Partner 4', 'Partner 5', 'Partner 6'];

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

/** A skill link: the courses on that topic, or "Coming soon" when there are none yet (see /courses?topic=). */
const topicLink = (label: string) => ({ label, href: `/courses?topic=${encodeURIComponent(label)}` });

export const footerSkillGroups: LinkGroup[] = [
  { title: 'In-demand careers', links: ['Data scientist', 'Full stack web developer', 'Cloud engineer', 'Project manager', 'Game developer'].map(topicLink) },
  { title: 'Web development', links: ['Web development', 'JavaScript', 'React', 'Angular', 'Java'].map(topicLink) },
  { title: 'IT certifications', links: ['Cloud practitioner', 'Cloud architect', 'Azure fundamentals', 'Kubernetes', 'Security+'].map(topicLink) },
  { title: 'Leadership', links: ['Leadership', 'Management skills', 'Project management', 'Personal productivity', 'Emotional intelligence'].map(topicLink) },
  { title: 'Certifications by skill', links: ['Cybersecurity', 'Project management', 'Cloud', 'Data analytics', 'HR management'].map(topicLink) },
  { title: 'Data science', links: ['Data science', 'Python', 'Machine learning', 'Generative AI', 'Deep learning'].map(topicLink) },
  { title: 'Communication', links: ['Communication skills', 'Presentation skills', 'Public speaking', 'Writing', 'PowerPoint'].map(topicLink) },
  { title: 'Business analytics', links: ['Microsoft Excel', 'SQL', 'Power BI', 'Data analysis', 'Business analysis'].map(topicLink) },
];

export const footerColumns: LinkGroup[] = [
  { title: 'About', links: [{ label: 'About us', href: '#' }, { label: 'Careers', href: '#' }, { label: 'Contact us', href: '#' }, { label: 'Blog', href: '#' }] },
  { title: 'Discover Qademy', links: [{ label: 'Get the app', href: '#' }, { label: 'Teach on Qademy', href: '/instructor' }, { label: 'Plans and pricing', href: '#' }, { label: 'Help and support', href: '#' }] },
  { title: 'Qademy for Business', links: [{ label: 'Qademy Business', href: '#' }] },
  { title: 'Legal and accessibility', links: [{ label: 'Accessibility statement', href: '#' }, { label: 'Privacy policy', href: '#' }, { label: 'Terms', href: '#' }, { label: 'Sitemap', href: '#' }] },
];
