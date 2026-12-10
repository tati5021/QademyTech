/**
 * Editing Markdown tables in the lesson editor: find the table around the cursor, add or remove a column or a row,
 * and write the table back with its columns lined up. Cells may contain `\|` (an escaped pipe).
 *
 *     | Item  | Cost |
 *     |-------|-----:|
 *     | Rent  |  900 |
 */

type Align = 'none' | 'left' | 'center' | 'right';

export interface TableAt {
  /** Offsets of the table in the text (end exclusive, without the last line break). */
  start: number;
  end: number;
  /** Header row first, then body rows; every row has the same number of cells. */
  header: string[];
  body: string[][];
  aligns: Align[];
  /** Where the cursor is: line 0 is the header, 1 the separator, 2… the body rows. */
  line: number;
  col: number;
}

/** A new text and the selection to put in it. */
export interface Edited {
  text: string;
  select: [number, number];
}

const ROW = /^\s*\|.*\|\s*$/;
const SEP_CELL = /^:?-+:?$/;
const PIPE = /(?<!\\)\|/g;

const cellsOf = (line: string) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());
const alignOf = (cell: string): Align => (cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : 'none');

/** The table the cursor is in, or null. */
export function tableAt(text: string, pos: number): TableAt | null {
  const lines = text.split('\n');
  const starts: number[] = [];
  let offset = 0;
  for (const l of lines) {
    starts.push(offset);
    offset += l.length + 1;
  }
  let i = starts.findLastIndex((s) => s <= pos);
  if (i < 0 || !ROW.test(lines[i])) return null;
  let a = i;
  while (a > 0 && ROW.test(lines[a - 1])) a--;
  let b = i;
  while (b < lines.length - 1 && ROW.test(lines[b + 1])) b++;
  if (b - a < 1) return null;
  const sep = cellsOf(lines[a + 1]);
  if (!sep.every((c) => SEP_CELL.test(c))) return null;

  const rows = lines.slice(a, b + 1).map(cellsOf);
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => [...r, ...Array<string>(width - r.length).fill('')].slice(0, width);
  const header = pad(rows[0]);
  const aligns = pad(sep).map((c) => (c ? alignOf(c) : 'none'));
  const body = rows.slice(2).map(pad);

  // The column: how many unescaped pipes come before the cursor on its line (the first one opens the row).
  const before = lines[i].slice(0, pos - starts[i]);
  const pipes = before.match(PIPE)?.length ?? 0;
  const col = Math.min(Math.max(pipes - 1, 0), width - 1);
  return { start: starts[a], end: starts[b] + lines[b].length, header, body, aligns, line: i - a, col };
}

/** The table as Markdown with its columns lined up, and the offset (inside it) of each cell's text. */
function render(header: string[], aligns: Align[], body: string[][]) {
  const widths = header.map((h, c) => Math.max(3, h.length, ...body.map((r) => r[c].length)));
  const sepCell = (c: number) => {
    const w = widths[c];
    const a = aligns[c];
    if (a === 'center') return `:${'-'.repeat(w - 2)}:`;
    if (a === 'right') return `${'-'.repeat(w - 1)}:`;
    if (a === 'left') return `:${'-'.repeat(w - 1)}`;
    return '-'.repeat(w);
  };
  const line = (cells: string[]) => `| ${cells.map((v, c) => v.padEnd(widths[c])).join(' | ')} |`;
  const lines = [line(header), line(header.map((_, c) => sepCell(c))), ...body.map(line)];
  /** Offset of cell (line, col) from the start of the table. */
  const cellOffset = (l: number, c: number) => {
    let o = 0;
    for (let k = 0; k < l; k++) o += lines[k].length + 1;
    o += 2;
    for (let k = 0; k < c; k++) o += widths[k] + 3;
    return o;
  };
  return { md: lines.join('\n'), cellOffset };
}

function replace(text: string, t: TableAt, header: string[], aligns: Align[], body: string[][], at: { line: number; col: number; selectAll?: boolean }): Edited {
  const { md, cellOffset } = render(header, aligns, body);
  const cell = at.line === 0 ? header[at.col] : at.line >= 2 ? body[at.line - 2][at.col] : '';
  const from = t.start + cellOffset(at.line, at.col);
  return { text: text.slice(0, t.start) + md + text.slice(t.end), select: [from, from + (at.selectAll ? cell.length : 0)] };
}

/** A new column to the right of the cursor's column. Its heading is selected, ready to be typed over. */
export function addColumn(text: string, t: TableAt): Edited {
  const at = t.col + 1;
  const header = [...t.header];
  header.splice(at, 0, `Column ${t.header.length + 1}`);
  const aligns = [...t.aligns];
  aligns.splice(at, 0, 'none');
  const body = t.body.map((r) => {
    const row = [...r];
    row.splice(at, 0, '');
    return row;
  });
  return replace(text, t, header, aligns, body, { line: 0, col: at, selectAll: true });
}

/** A new row below the cursor's row (below the heading when the cursor is in the heading). */
export function addRow(text: string, t: TableAt): Edited {
  const index = Math.max(t.line - 2 + 1, 0); // body index of the new row
  const body = [...t.body];
  body.splice(index, 0, t.header.map(() => ''));
  return replace(text, t, t.header, t.aligns, body, { line: index + 2, col: 0 });
}

/** Remove the cursor's column (a table keeps at least one). */
export function removeColumn(text: string, t: TableAt): Edited | null {
  if (t.header.length <= 1) return null;
  const drop = <T,>(r: T[]) => r.filter((_, c) => c !== t.col);
  const col = Math.min(t.col, t.header.length - 2);
  return replace(text, t, drop(t.header), drop(t.aligns), t.body.map(drop), { line: t.line === 1 ? 0 : t.line, col });
}

/** Remove the cursor's body row (the heading row stays). */
export function removeRow(text: string, t: TableAt): Edited | null {
  if (t.line < 2) return null;
  const body = t.body.filter((_, r) => r !== t.line - 2);
  const line = body.length ? Math.min(t.line, body.length + 1) : 0;
  return replace(text, t, t.header, t.aligns, body, { line, col: t.col });
}

/** A new table with `cols` columns and `rows` body rows; the first heading is selected. */
export function newTable(cols: number, rows: number): { md: string; select: [number, number] } {
  const header = Array.from({ length: cols }, (_, c) => `Column ${c + 1}`);
  const { md, cellOffset } = render(
    header,
    header.map(() => 'none'),
    Array.from({ length: rows }, () => header.map(() => '')),
  );
  const at = cellOffset(0, 0);
  return { md, select: [at, at + header[0].length] };
}
