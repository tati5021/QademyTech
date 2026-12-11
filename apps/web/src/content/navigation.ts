/**
 * Header menu content: the Explore menu tree and the small hover cards.
 * Levels: top item -> subcategory -> popular topics (at most three levels).
 * Links go to the catalog with a filter or search query until those pages exist.
 */

export interface MenuNode {
  label: string;
  href: string;
  children?: MenuNode[];
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const topic = (label: string): MenuNode => ({ label, href: `/courses?q=${encodeURIComponent(label)}` });

/** A category with subcategories, each with popular topics. */
function category(label: string, subs: Record<string, string[]>): MenuNode {
  const cat = slug(label);
  return {
    label,
    href: `/courses?category=${cat}`,
    children: Object.entries(subs).map(([sub, topics]) => ({
      label: sub,
      href: `/courses?category=${cat}&sub=${slug(sub)}`,
      children: topics.map(topic),
    })),
  };
}

/** A goal whose children are direct links (two levels). */
function goal(label: string, items?: string[]): MenuNode {
  return { label, href: `/courses?goal=${slug(label)}`, children: items?.map(topic) };
}

export const exploreGoals: MenuNode[] = [
  goal('Prepare for a certification', ['Cloud certifications', 'Project management (PMP)', 'Cybersecurity', 'Data analytics', 'IT support']),
  goal('Learn AI', ['AI fundamentals', 'Generative AI', 'Prompt engineering', 'AI for business', 'Machine learning']),
  goal('Learn Quantum Computing', ['Quantum computing fundamentals','Quantum algorithms', 'Qiskit', 'Quantum machine learning']),
  goal('Launch a new career', ['Data analyst', 'Web developer', 'Cloud engineer', 'Project manager', 'UX designer']),
  goal('Practice with coding exercises'),
  goal('Qademy community'),
];

export const exploreCategories: MenuNode[] = [
  category('IT & Software', {
    'Web development': ['JavaScript', 'React', 'Node.js', 'HTML and CSS', 'Next.js'],
    'Data science': ['Python', 'Machine learning', 'Data analysis', 'Deep learning', 'Statistics'],
    'Mobile development': ['Android', 'iOS', 'Flutter', 'React Native', 'Kotlin'],
    'Programming languages': ['Python', 'C', 'C++', 'JavaScript'],
    'Game development': ['Unity', 'Unreal Engine', 'Game design', 'C#', 'Blender'],
    'Databases': ['SQL', 'PostgreSQL', 'MongoDB', 'MySQL', 'Database design'],
    'Software testing': ['Selenium', 'Automation testing', 'Manual testing', 'API testing', 'Playwright'],
    'IT certifications': ['Cloud practitioner', 'Azure fundamentals', 'CompTIA A+', 'Security+', 'CCNA'],
    'Network and security': ['Cybersecurity', 'Ethical hacking', 'Network security', 'Linux security', 'Cloud security'],
    Hardware: ['Computer hardware', 'Electronics', 'Arduino', 'Raspberry Pi', 'PLC'],
    'Operating systems': ['Linux', 'Windows server', 'Shell scripting', 'macOS', 'Active Directory'],
    'Cloud and DevOps': ['AWS', 'Azure', 'Docker', 'Kubernetes', 'Terraform'],
  }),
  category('Office Productivity', {
    Microsoft: ['Excel', 'PowerPoint', 'Word', 'Power BI', 'Outlook'],
    Google: ['Google Sheets', 'Google Workspace', 'Google Docs', 'Looker Studio', 'Gmail'],
    'Other tools': ['Notion', 'Slack', 'Trello', 'Zoom', 'Airtable'],
  }),
  category('Design', {
    'Web and UI design': ['Figma', 'UI design', 'UX design', 'Design systems', 'Prototyping'],
    'Graphic design': ['Photoshop', 'Illustrator', 'Canva', 'Logo design', 'Typography'],
    '3D and animation': ['Blender', 'After Effects', 'Motion graphics', '3D modelling', 'Character animation'],
    'Architectural design': ['AutoCAD', 'Revit', 'SketchUp', 'Interior design', '3ds Max'],
  }),
  category('Health & Fitness', {
    Fitness: ['Strength training', 'Home workouts', 'Running', 'Mobility', 'Calisthenics'],
    'Nutrition and diet': ['Nutrition', 'Meal planning', 'Healthy cooking', 'Weight loss', 'Sports nutrition'],
    'Yoga and mental health': ['Yoga', 'Meditation', 'Stress management', 'Sleep', 'Breathwork'],
  }),
];

export const businessMenu: MenuNode[] = [
  { label: 'Compare plans', href: '#' },
  { label: 'Request a demo', href: '#' },
];

export const teachCard = {
  text: 'Turn what you know into an opportunity and reach learners everywhere.',
  cta: { label: 'Learn more', href: '/instructor' },
};

/** A live category (from the catalog API): a name, its slug, and its subcategories. */
interface LiveCategory {
  slug: string;
  name: string;
  children: { slug: string; name: string }[];
}

/**
 * The Explore menu with the real categories merged in, so a category or subcategory added when a course is approved
 * shows up straight away. A live category whose name matches a menu entry (e.g. "Web development" under IT & Software)
 * lists its subcategories first, linking to their courses; one that matches nothing is added as its own entry.
 */
export function withLiveCategories(menu: MenuNode[], live: LiveCategory[]): MenuNode[] {
  const tree = structuredClone(menu);
  const subsOf = (c: LiveCategory): MenuNode[] => c.children.map((s) => ({ label: s.name, href: `/courses?category=${c.slug}&sub=${s.slug}` }));
  const merge = (node: MenuNode, c: LiveCategory) => {
    node.href = `/courses?category=${c.slug}`;
    const real = subsOf(c);
    const names = new Set(real.map((r) => r.label.toLowerCase()));
    node.children = [...real, ...(node.children ?? []).filter((t) => !names.has(t.label.toLowerCase()))];
  };
  for (const c of live) {
    if (!c.children.length) continue;
    const key = slug(c.name);
    const top = tree.find((t) => slug(t.label) === key || slug(t.label) === c.slug);
    // The menu's third level is "popular topics": a live category matching a second-level entry puts its subcategories there.
    const second = top ? null : tree.flatMap((t) => t.children ?? []).find((n) => slug(n.label) === key || slug(n.label) === c.slug);
    if (second) merge(second, c);
    else if (top) {
      // A top-level match: each live subcategory becomes (or links) a second-level entry.
      for (const s of subsOf(c)) {
        const same = top.children?.find((n) => n.label.toLowerCase() === s.label.toLowerCase());
        if (same) same.href = s.href;
        else (top.children ??= []).unshift(s);
      }
    } else tree.push({ label: c.name, href: `/courses?category=${c.slug}`, children: subsOf(c) });
  }
  return tree;
}
