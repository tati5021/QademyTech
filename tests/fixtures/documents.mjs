/**
 * Small Word and PDF files made in code, for testing Insert file (UT-MDI-02, UT-MDI-03, UI-50): they hold exactly
 * what the tests expect, and no binary files need keeping in the repository.
 */
import JSZip from 'jszip';

// ------------------------------------------------------------------------------------------------ Word (.docx)

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (text, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const para = (runs, props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`;
const style = (id) => `<w:pStyle w:val="${id}"/>`;
const item = (text, numId) => para(run(text), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr>`);
const cell = (text) => `<w:tc>${para(run(text))}</w:tc>`;
/** A 1×1 transparent PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/**
 * A Word document: a Heading 1, a paragraph with bold, italic, superscript, underline and strikethrough, a link, a
 * bulleted and a numbered list, a 2×2 table, a picture and a Heading 2. The link goes to `link` (UT-MDI-04 gives a
 * javascript: one).
 */
export async function makeDocx({ link = 'https://www.ibm.com/think' } = {}) {
  const picture = `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="9525" cy="9525"/><wp:docPr id="1" name="Picture 1" descr="Tiers"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="image1.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const body = [
    para(run('Agent orchestration'), style('Heading1')),
    para(
      run('Agents work ') + run('together', '<w:b/>') + run(', ') + run('in order', '<w:i/>') + run(', with E = mc') + run('2', '<w:vertAlign w:val="superscript"/>') +
        run(' and ') + run('key', '<w:u w:val="single"/>') + run(' and ') + run('old', '<w:strike/>') + run('.'),
    ),
    para(`<w:hyperlink r:id="rIdLink">${run('IBM Think', '<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`),
    item('Plan the work', 1),
    item('Assign agents', 1),
    item('First step', 2),
    item('Second step', 2),
    `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid><w:tr>${cell('Tier')}${cell('Role')}</w:tr><w:tr>${cell('High')}${cell('Strategy | plan')}</w:tr></w:tbl>`,
    para(picture),
    para(run('Steps'), style('Heading2')),
  ].join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rIdNumbering" Type="${R}/numbering" Target="numbering.xml"/><Relationship Id="rIdLink" Type="${R}/hyperlink" Target="${esc(link)}" TargetMode="External"/><Relationship Id="rIdImg" Type="${R}/image" Target="media/image1.png"/></Relationships>`);
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/></w:style></w:styles>`);
  zip.file('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8"?><w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body}</w:body></w:document>`);
  zip.file('word/media/image1.png', PNG);
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** The Markdown makeDocx's document becomes (after prepareMarkdownFile). */
export const DOCX_MARKDOWN = [
  '# Agent orchestration',
  '',
  'Agents work **together**, _in order_, with E = mc^2^ and ++key++ and ~~old~~.',
  '',
  '[IBM Think](https://www.ibm.com/think)',
  '',
  '- Plan the work',
  '- Assign agents',
  '',
  '1. First step',
  '2. Second step',
  '',
  '| Tier | Role |',
  '| --- | --- |',
  '| High | Strategy \\| plan |',
  '',
  '## Steps',
  '',
].join('\n');

// ------------------------------------------------------------------------------------------------ PDF

/** A PDF string literal: ( ) \ escaped; a bullet is WinAnsi 149. */
const pdfText = (s) => `(${s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/•/g, '\\225')})`;

/**
 * A three-page PDF in Helvetica. Every page has the running header "Agent notes" and its page number at the foot.
 * Page 1: a 24-point title, a 12-point paragraph over two lines with a word broken by a hyphen, a 16-point heading,
 * two bulleted and two numbered lines. Pages 2 and 3: a paragraph each.
 */
export function makePdf() {
  return buildPdf(pdfPages());
}

/** A one-page PDF with a drawing and no text, as a scanned page is. */
export const makeBlankPdf = () => buildPdf([['0 0.5 0.5 rg 72 400 300 200 re f']]);

function pdfPages() {
  const line = (size, x, y, text, font = 'F1') => `BT /${font} ${size} Tf ${x} ${y} Td ${pdfText(text)} Tj ET`;
  const frame = (n) => [line(9, 72, 780, 'Agent notes'), line(9, 300, 40, String(n))];
  const pages = [
    [
      ...frame(1),
      line(24, 72, 720, 'Agent orchestration', 'F2'),
      line(12, 72, 690, 'Agents work together in a sys-'),
      line(12, 72, 675, 'tem of tiers, each with a role.'),
      line(16, 72, 640, 'Steps', 'F2'),
      line(12, 72, 615, '• Plan the work'),
      line(12, 72, 600, '• Assign agents'),
      line(12, 72, 570, '1. First step'),
      line(12, 72, 555, '2. Second step'),
    ],
    [...frame(2), line(12, 72, 720, 'The second page explains routing.')],
    [...frame(3), line(12, 72, 720, 'The third page explains memory.')],
  ];
  return pages;
}

/** A PDF of pages, each a list of content-stream operators, in Helvetica (F1) and Helvetica Bold (F2). */
function buildPdf(pages) {
  const objects = [];
  const add = (body) => objects.push(body) && objects.length;
  const catalog = add('');
  const tree = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = pages.map((ops) => {
    const stream = ops.join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

/** The Markdown makePdf's text becomes: the header and page numbers left out, the broken word put back together. */
export const PDF_MARKDOWN = [
  '# Agent orchestration',
  '',
  'Agents work together in a system of tiers, each with a role.',
  '',
  '## Steps',
  '',
  '- Plan the work',
  '- Assign agents',
  '',
  '1. First step',
  '2. Second step',
  '',
  'The second page explains routing.',
  '',
  'The third page explains memory.',
  '',
].join('\n');
