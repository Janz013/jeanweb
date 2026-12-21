const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const NAVY = '#0e3d5c';
const MUTED = '#64748b';
const LINE = '#e2e8f0';
const SKY = '#0ea5e9';
/** The agency's wide logo (navy lettering on a clear background), bundled with the server. */
const LOGO = path.join(__dirname, '..', '..', 'assets', 'brand', 'logo-wide.png');
let logoBytes;
/** The logo as bytes (read once). pdfkit's bundled build cannot open a file path, but takes a Buffer anywhere. */
function logo() {
  if (logoBytes === undefined) logoBytes = fs.existsSync(LOGO) ? fs.readFileSync(LOGO) : null;
  return logoBytes;
}
/** "PARTIALLY_PAID" → "Partly paid", "GCASH" → "GCash", "BANK_TRANSFER" → "Bank transfer". */
const WORDS = { PARTIALLY_PAID: 'Partly paid', GCASH: 'GCash' };
const humanize = (v) => (typeof v === 'string' && /^[A-Z][A-Z_]+$/.test(v) ? WORDS[v] ?? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : v);
// pdfkit's built-in fonts can't draw "₱", so PDFs use "PHP".
const php = (v) => `PHP ${Number(v ?? 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Start a PDF streamed straight into the HTTP response. */
function startPdf(res, filename, { landscape = false } = {}) {
  const doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 40, bufferPages: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  doc.pipe(res);
  return doc;
}

const KEEP_ON_ONE_LINE = ['money', 'int', 'date', 'check'];

/**
 * Column widths that fit the content: each column gets the width of its longest line; when that is too wide
 * for the page, only text columns give way (the widest first), so numbers, dates and short words never wrap.
 */
function fitWidths(doc, columns, rows, usable, fontSize) {
  const natural = columns.map((c) => {
    if (c.type === 'check') return 34;
    let w = doc.font('Helvetica-Bold').fontSize(fontSize).widthOfString(String(c.label));
    doc.font('Helvetica-Bold'); // totals rows are bold, so measure as bold
    for (const r of rows) w = Math.max(w, doc.widthOfString(String(r[c.key] ?? '')));
    return Math.ceil(w) + 10;
  });
  const sum = natural.reduce((a, n) => a + n, 0);
  if (sum <= usable) return natural.map((n) => n + ((usable - sum) * n) / sum);
  const fixed = columns.map((c) => KEEP_ON_ONE_LINE.includes(c.type));
  const room = usable - natural.reduce((a, n, i) => a + (fixed[i] ? n : 0), 0);
  const flex = natural.filter((_, i) => !fixed[i]);
  if (!flex.length || room < flex.length * 40) return null; // too tight to be clever: fall back to the weights
  // Largest cap with sum(min(width, cap)) <= room, so short text columns keep their full width.
  let lo = 0;
  let hi = Math.max(...flex);
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (flex.reduce((a, n) => a + Math.min(n, mid), 0) <= room) lo = mid;
    else hi = mid;
  }
  return natural.map((n, i) => (fixed[i] ? n : Math.min(n, lo)));
}

/**
 * Table with a navy header row, light row lines, page breaks and a repeated header.
 * Column options: `align`, `width` (relative), `type: 'check'` (an empty tick box for pen and paper),
 * `color(row)` (text colour per cell). `{ total: true }` styles the last row as a totals row and keeps it on
 * the same page as the row before it. `{ fit: true }` sizes the columns to their content.
 */
function table(doc, columns, rows, { headerFill = NAVY, headerColor = '#ffffff', fontSize = 8.5, total = false, fit = false } = {}) {
  const left = doc.page.margins.left;
  const usable = doc.page.width - left - doc.page.margins.right;
  const totalWeight = columns.reduce((sum, c) => sum + (c.width ?? 1), 0);
  const widths = (fit && fitWidths(doc, columns, rows, usable, fontSize)) || columns.map((c) => ((c.width ?? 1) / totalWeight) * usable);
  const pad = fontSize > 8 ? 5 : 3.5;
  const rowHeight = (cells, font) => Math.max(...cells.map((cell, i) => doc.font(font).fontSize(fontSize).heightOfString(String(cell ?? ''), { width: widths[i] - 8 })), fontSize + 2) + pad * 2;
  const drawRow = (cells, { head = false, bold = head, fill, color = '#0f172a', source, keepWith = 0 } = {}) => {
    const font = bold ? 'Helvetica-Bold' : 'Helvetica';
    const h = rowHeight(cells, font);
    if (doc.y + h + keepWith > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      if (!head) drawRow(columns.map((c) => c.label), { head: true, fill: headerFill, color: headerColor });
    }
    const y = doc.y;
    if (fill) doc.rect(left, y, usable, h).fill(fill);
    let x = left;
    cells.forEach((cell, i) => {
      const col = columns[i];
      if (!head && col.type === 'check') {
        doc.lineWidth(0.8).strokeColor('#94a3b8').rect(x + widths[i] / 2 - 4.5, y + pad + 0.5, 9, 9).stroke();
      } else {
        const c = (!head && source && col.color?.(source)) || color;
        doc.fillColor(c).font(font).fontSize(fontSize).text(String(cell ?? ''), x + 4, y + pad, { width: widths[i] - 8, align: col.align ?? 'left' });
      }
      x += widths[i];
    });
    if (!head) doc.lineWidth(0.5).strokeColor(LINE).moveTo(left, y + h).lineTo(left + usable, y + h).stroke();
    doc.y = y + h;
    doc.x = left;
  };
  drawRow(columns.map((c) => c.label), { head: true, fill: headerFill, color: headerColor });
  rows.forEach((r, idx) => {
    const isTotal = total && idx === rows.length - 1;
    // The row just before the totals row brings the totals row's height along, so totals never sit alone.
    const keepWith = total && idx === rows.length - 2 ? rowHeight(columns.map((c) => rows[idx + 1][c.key]), 'Helvetica-Bold') : 0;
    drawRow(columns.map((c) => r[c.key]), isTotal ? { bold: true, fill: '#e0f2fe', color: NAVY, source: r } : { fill: idx % 2 ? '#f8fafc' : undefined, source: r, keepWith });
  });
}

/**
 * Title block under the letterhead: a small spaced-out label, the title in navy, and a muted line under it.
 * `aside` is a short right-aligned note (e.g. when the document was made for).
 */
function titleBlock(doc, { eyebrow, title, subtitle, aside }) {
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;
  const top = doc.y;
  const titleW = aside ? width - 230 : width;
  if (aside) doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(aside, x + width - 220, top + 2, { width: 220, align: 'right' });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(eyebrow.toUpperCase(), x, top, { characterSpacing: 1, width: titleW });
  doc.font('Helvetica-Bold').fontSize(18).fillColor(NAVY).text(title, x, top + 12, { width: titleW });
  if (subtitle) doc.moveDown(0.15).font('Helvetica').fontSize(9).fillColor(MUTED).text(subtitle, x, doc.y, { width: titleW });
  doc.x = x;
  doc.y += 14;
}

/** A row of figure boxes: [{ label, value, color }]. */
function stats(doc, items) {
  if (!items.length) return;
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;
  const gap = 10;
  const w = (width - gap * (items.length - 1)) / items.length;
  const y = doc.y;
  items.forEach((it, i) => {
    const bx = x + i * (w + gap);
    doc.lineWidth(0.8).roundedRect(bx, y, w, 44, 6).fillAndStroke('#f8fafc', LINE);
    doc.font('Helvetica-Bold').fontSize(7).fillColor(MUTED).text(String(it.label).toUpperCase(), bx + 12, y + 9, { width: w - 24, characterSpacing: 0.6, lineBreak: false, ellipsis: true });
    doc.font('Helvetica-Bold').fontSize(13).fillColor(it.color ?? NAVY).text(String(it.value), bx + 12, y + 21, { width: w - 24, lineBreak: false, ellipsis: true });
  });
  doc.x = x;
  doc.y = y + 44 + 16;
}

/** A soft box for an empty list ("No reservations for this departure."). */
function emptyNote(doc, text) {
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;
  const y = doc.y;
  doc.lineWidth(0.8).roundedRect(x, y, width, 40, 6).fillAndStroke('#f8fafc', LINE);
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTED).text(text, x, y + 15, { width, align: 'center' });
  doc.y = y + 52;
}

/**
 * "Generated … · Page 1 of 2" at the foot of every page. It sits inside the bottom margin, so the margin is
 * lifted while it is written: otherwise pdfkit sees text past the margin and starts a new, blank page.
 */
function footer(doc, note) {
  const range = doc.bufferedPageRange();
  const stamp = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 28;
    const x = doc.page.margins.left;
    const width = doc.page.width - x - doc.page.margins.right;
    doc.font('Helvetica').fontSize(7).fillColor(MUTED);
    if (note) doc.text(note, x, y, { width, align: 'left', lineBreak: false });
    doc.text(`Generated ${stamp} · Page ${i + 1} of ${range.count}`, x, y, { width, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
}

/**
 * Letterhead: the logo on the left, the business name and contact lines on the right, and a thin sky-blue rule.
 * Falls back to the name in navy when the logo file is missing.
 */
function letterhead(doc, company) {
  const x = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const top = doc.page.margins.top;
  if (logo()) doc.image(logo(), x, top, { height: 46 });
  else doc.font('Helvetica-Bold').fontSize(14).fillColor(NAVY).text(company.name, x, top + 14, { width: 260 });
  const place = company.address && company.city && company.address.includes(company.city) ? company.address : [company.address, company.city].filter(Boolean).join(', ');
  const lines = [company.phone, company.email, place].filter(Boolean);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(NAVY).text(company.name ?? '', x + 200, top + 2, { width: right - x - 200, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor(MUTED);
  for (const l of lines) doc.text(l, x + 200, doc.y + 1, { width: right - x - 200, align: 'right' });
  const y = Math.max(top + 54, doc.y + 8);
  doc.strokeColor(SKY).lineWidth(1.5).moveTo(x, y).lineTo(right, y).stroke();
  doc.x = x;
  doc.y = y + 16;
}

/** A small rounded label, e.g. a status. Returns its width. */
function pill(doc, text, x, y, { fill, color }) {
  doc.font('Helvetica-Bold').fontSize(8);
  const w = doc.widthOfString(text) + 14;
  doc.roundedRect(x, y, w, 16, 8).fill(fill);
  doc.fillColor(color).text(text, x, y + 4.5, { width: w, align: 'center', lineBreak: false });
  return w;
}

/** Section title with a short sky-blue underline. */
function sectionTitle(doc, text) {
  const x = doc.page.margins.left;
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(NAVY).text(text, x, doc.y);
  doc.strokeColor(SKY).lineWidth(1.5).moveTo(x, doc.y + 2).lineTo(x + 24, doc.y + 2).stroke();
  doc.y += 9;
}

/**
 * A light card holding label/value rows. Returns the card's bottom y.
 * `rows` are [label, value, { bold, color, right, wide, sub }]: `right` is a right-aligned amount on the same line,
 * `wide` lets the value use the label's space too, and `sub` is a small muted line under the value;
 * or { divider: 'Heading' } for a thin rule with a small heading inside the card.
 * `minHeight` stretches the card, so two columns of cards can end level.
 */
function cardLayout(doc, rows, width) {
  const pad = 12;
  const labelW = Math.min(110, width * 0.38);
  const lines = rows.map((r) => {
    if (r.divider) return { h: 26 };
    const [, v, o] = r;
    doc.font('Helvetica-Bold').fontSize(9);
    const rightW = o?.right ? doc.widthOfString(String(o.right)) + 10 : 0;
    const valueW = width - pad * 2 - (o?.wide ? 0 : labelW) - rightW;
    let h = doc.font(o?.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).heightOfString(String(v ?? '—'), { width: valueW }) + 6;
    if (o?.sub) h += doc.font('Helvetica').fontSize(8).heightOfString(String(o.sub), { width: valueW }) + 1;
    return { h: Math.max(h, 18), valueW };
  });
  return { pad, labelW, lines, height: pad + 16 + lines.reduce((a, l) => a + l.h, 0) + pad - 6 };
}

const cardHeight = (doc, rows, width) => cardLayout(doc, rows, width).height;

function card(doc, title, rows, x, y, width, { minHeight = 0 } = {}) {
  const { pad, labelW, lines, height } = cardLayout(doc, rows, width);
  const h = Math.max(height, minHeight);
  doc.lineWidth(1).roundedRect(x, y, width, h, 6).fillAndStroke('#f8fafc', LINE);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(NAVY).text(title.toUpperCase(), x + pad, y + pad, { width: width - pad * 2, characterSpacing: 0.6 });
  let cy = y + pad + 16;
  rows.forEach((r, i) => {
    if (r.divider) {
      doc.lineWidth(0.6).strokeColor(LINE).moveTo(x + pad, cy + 5).lineTo(x + width - pad, cy + 5).stroke();
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(MUTED).text(r.divider.toUpperCase(), x + pad, cy + 11, { characterSpacing: 0.6, lineBreak: false });
      cy += lines[i].h;
      return;
    }
    const [k, v, o] = r;
    const vx = x + pad + (o?.wide ? 0 : labelW);
    if (!o?.wide) doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(k, x + pad, cy + 0.5, { width: labelW - 6 });
    doc.font(o?.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(o?.color ?? '#0f172a').text(String(v ?? '—'), vx, cy, { width: lines[i].valueW });
    if (o?.sub) doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(String(o.sub), vx, doc.y + 1, { width: lines[i].valueW });
    if (o?.right) doc.font('Helvetica-Bold').fontSize(9).fillColor(o.rightColor ?? '#0f172a').text(String(o.right), x + pad, cy, { width: width - pad * 2, align: 'right' });
    cy += lines[i].h;
  });
  return y + h;
}

/** A framed box with lines for the staff member's signature and the date. */
function signatureBox(doc, x, y, width, height, { title = 'Verified by', name } = {}) {
  const pad = 12;
  doc.lineWidth(1).roundedRect(x, y, width, height, 6).fillAndStroke('#ffffff', LINE);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(NAVY).text(title.toUpperCase(), x + pad, y + pad, { characterSpacing: 0.6, lineBreak: false });
  const lineY = y + height - 24;
  const dateW = 78;
  const sigW = width - pad * 3 - dateW;
  doc.lineWidth(0.8).strokeColor('#94a3b8');
  doc.moveTo(x + pad, lineY).lineTo(x + pad + sigW, lineY).stroke();
  doc.moveTo(x + width - pad - dateW, lineY).lineTo(x + width - pad, lineY).stroke();
  if (name) doc.font('Helvetica').fontSize(9).fillColor('#0f172a').text(name, x + pad, lineY - 13, { width: sigW, align: 'center', lineBreak: false });
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED);
  doc.text('Signature over printed name', x + pad, lineY + 4, { width: sigW, align: 'center', lineBreak: false });
  doc.text('Date', x + width - pad - dateW, lineY + 4, { width: dateW, align: 'center', lineBreak: false });
}

module.exports = { startPdf, table, humanize, footer, php, letterhead, titleBlock, stats, emptyNote, pill, sectionTitle, card, cardHeight, signatureBox, NAVY, MUTED, SKY };
