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
    .replace(/\+\+/g, 'pp')
    .replace(/#/g, 'sharp')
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
  { label: 'Learning paths', href: '/paths' },
  { label: 'Career tracks', href: '/career-tracks' },
  { label: 'Skill tests', href: '/skill-tests' },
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
  { label: 'Your team', href: '/business' },
  { label: 'Buy seats', href: '/business/buy' },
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
 * The Explore menu with the real categories merged in, so a category added, renamed or reordered by an admin
 * (FR-ADM-002) shows up straight away. A live category that matches a menu entry by name or address (e.g. "Web
 * development" under IT & Software) takes its place, with its own name and its subcategories first, linking to their
 * courses; one that matches nothing is added as its own entry. On every level the real categories come first, in the
 * admins' order, and the built-in entries after them.
 */
export function withLiveCategories(menu: MenuNode[], live: LiveCategory[]): MenuNode[] {
  const tree = structuredClone(menu);
  const matches = (c: { slug: string; name: string }) => (n: MenuNode) => [slug(c.name), c.slug].includes(slug(n.label));
  // Where each entry with real courses goes among them.
  const place = new Map<MenuNode, number>();
  const realFirst = (nodes: MenuNode[]) => nodes.sort((a, b) => (place.get(a) ?? Infinity) - (place.get(b) ?? Infinity) || 0);
  /** Put a category's subcategories into an entry: each in place of the entry it matches, or as a new one. */
  const addSubs = (node: MenuNode, c: LiveCategory) => {
    const nodes = (node.children ??= []);
    c.children.forEach((s, i) => {
      let same = nodes.find((n) => !place.has(n) && matches(s)(n));
      if (!same) nodes.push((same = { label: s.name, href: '' }));
      Object.assign(same, { label: s.name, href: `/courses?category=${c.slug}&sub=${s.slug}` });
      place.set(same, i);
    });
    realFirst(nodes);
  };
  live.forEach((c, i) => {
    if (!c.children.length) return;
    let top = tree.find(matches(c));
    let node = top;
    // The menu's third level is "popular topics": a live category matching a second-level entry puts its subcategories there.
    if (!node) {
      top = tree.find((t) => t.children?.some(matches(c)));
      node = top?.children?.find(matches(c));
    }
    if (!node) tree.push((node = top = { label: c.name, href: '' }));
    Object.assign(node, { label: c.name, href: `/courses?category=${c.slug}` });
    addSubs(node, c);
    place.set(node, i);
    // An entry that holds a real category goes where the first of them is.
    if (top && !place.has(top)) place.set(top, i);
  });
  for (const t of tree) if (t.children) realFirst(t.children);
  return realFirst(tree);
}
