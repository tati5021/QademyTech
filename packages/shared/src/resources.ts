/**
 * Lecture resources (FR-LRN-005, FR-INS-004): files an instructor attaches to a page in the course builder, such as
 * PDFs, code and slides, which learners download from that page in the player.
 *
 * A file is stored once, under a random name that never changes (`file`), and keeps the name it was uploaded with
 * (`name`) for the download. Learners get it only for pages they may open: every page when enrolled, otherwise the
 * free preview pages.
 */

export interface DraftResource {
  /** Stable id within the course. */
  id: string;
  /** The name learners see and download it as, e.g. "Week 1 slides.pdf". */
  name: string;
  /** The stored file: 24 hex characters and the extension, e.g. 3f9c…e1.pdf. */
  file: string;
  /** Size in bytes. */
  size: number;
}

export const RESOURCE_LIMITS = {
  /** Largest file, in bytes (50 MB). */
  bytes: 50 * 1024 * 1024,
  /** Files on one page. */
  perPage: 10,
  /** Longest download name. */
  name: 120,
} as const;

/** File types learners can download, by extension, with the type each is served as. */
export const RESOURCE_TYPES: Record<string, string> = {
  // Documents and slides
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odp: 'application/vnd.oasis.opendocument.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  // Text, data and code (always sent as plain text, never as something a browser would run)
  txt: 'text/plain',
  md: 'text/plain',
  csv: 'text/csv',
  json: 'text/plain',
  xml: 'text/plain',
  yaml: 'text/plain',
  yml: 'text/plain',
  sql: 'text/plain',
  py: 'text/plain',
  ipynb: 'text/plain',
  js: 'text/plain',
  ts: 'text/plain',
  java: 'text/plain',
  c: 'text/plain',
  h: 'text/plain',
  cpp: 'text/plain',
  hpp: 'text/plain',
  cs: 'text/plain',
  go: 'text/plain',
  rs: 'text/plain',
  html: 'text/plain',
  css: 'text/plain',
  // Archives and images
  zip: 'application/zip',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

/** For a file input's accept attribute. */
export const RESOURCE_ACCEPT = Object.keys(RESOURCE_TYPES).map((e) => `.${e}`).join(',');

/** The only stored names: 24 hex characters, a dot and an allowed extension. */
export const RESOURCE_FILE = new RegExp(`^[a-f0-9]{24}\\.(${Object.keys(RESOURCE_TYPES).join('|')})$`);

/** The extension of a file name, lower case and without the dot ('' when it has none). */
export const extensionOf = (name: string) => /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1].toLowerCase() ?? '';

/** Whether learners may be given a file of this name. */
export const isResourceType = (name: string) => Object.hasOwn(RESOURCE_TYPES, extensionOf(name));

/** A download name made safe: no folders, no control characters, trimmed, and keeping its extension when shortened. */
export function cleanResourceName(name: string): string {
  const base = name.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '').replace(/\s+/g, ' ').trim();
  if (base.length <= RESOURCE_LIMITS.name) return base || 'file';
  const ext = extensionOf(base);
  const keep = RESOURCE_LIMITS.name - (ext ? ext.length + 1 : 0);
  return `${base.slice(0, keep).trim()}${ext ? `.${ext}` : ''}`;
}

/** A size for people: "840 KB", "2.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}
