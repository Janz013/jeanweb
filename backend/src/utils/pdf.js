const PDFDocument = require('pdfkit');

const NAVY = '#0e3d5c';
const MUTED = '#64748b';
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

function header(doc, companyName, title, subtitle) {
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(16).text(companyName);
  doc.moveDown(0.2).font('Helvetica-Bold').fontSize(13).text(title);
  if (subtitle) doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(subtitle);
  doc.moveDown(0.6).strokeColor('#38bdf8').lineWidth(2).moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke();
  doc.moveDown(0.8).fillColor('#000000');
}

/** Two-column label/value block. */
function keyValues(doc, rows) {
  const x = doc.page.margins.left;
  for (const [k, v] of rows) {
    const y = doc.y;
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(k, x, y, { width: 150 });
    doc.font('Helvetica').fontSize(10).fillColor('#000000').text(String(v ?? '—'), x + 160, y, { width: doc.page.width - x * 2 - 160 });
    doc.moveDown(0.35);
  }
  doc.x = x;
}

/** Simple table with header row, zebra striping, page breaks and repeated headers. */
function table(doc, columns, rows) {
  const left = doc.page.margins.left;
  const usable = doc.page.width - left - doc.page.margins.right;
  const totalWeight = columns.reduce((sum, c) => sum + (c.width ?? 1), 0);
  const widths = columns.map((c) => ((c.width ?? 1) / totalWeight) * usable);
  const drawRow = (cells, { bold = false, fill } = {}) => {
    const heights = cells.map((cell, i) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).heightOfString(String(cell ?? ''), { width: widths[i] - 6 }));
    const h = Math.max(...heights) + 6;
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      if (!bold) drawRow(columns.map((c) => c.label), { bold: true, fill: '#e2e8f0' });
    }
    const y = doc.y;
    if (fill) doc.rect(left, y, usable, h).fill(fill);
    let x = left;
    cells.forEach((cell, i) => {
      doc.fillColor('#000000').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
        .text(String(cell ?? ''), x + 3, y + 3, { width: widths[i] - 6, align: columns[i].align ?? 'left' });
      x += widths[i];
    });
    doc.y = y + h;
    doc.x = left;
  };
  drawRow(columns.map((c) => c.label), { bold: true, fill: '#e2e8f0' });
  rows.forEach((r, idx) => drawRow(columns.map((c) => r[c.key]), { fill: idx % 2 ? '#f8fafc' : undefined }));
}

function footer(doc) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - 30;
    doc.font('Helvetica').fontSize(7).fillColor(MUTED)
      .text(`Generated ${new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' })} · Page ${i + 1} of ${range.count}`, doc.page.margins.left, y, { width: doc.page.width - 80, align: 'right', lineBreak: false });
  }
}

module.exports = { startPdf, header, keyValues, table, footer, php };
