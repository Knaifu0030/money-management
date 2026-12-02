/* Penny — PDF and Excel reports. Libraries are loaded only when an export is requested. */
(() => {
'use strict';

const loaded = {};
function need(src) {
  return (loaded[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  }));
}
const GREEN = [16, 163, 127], INK = [23, 24, 28], MUTED = [110, 113, 122], RED = [214, 60, 66], LINE = [232, 230, 224];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const plain = (s) => /^[\x20-\x7E\xA0-\xFF]*$/.test(s);
const prettyDate = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
const monthLabel = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' }); };

function monthly(rows) {
  const m = {};
  for (const t of rows) {
    const k = t.date.slice(0, 7); m[k] ||= { inc: 0, out: 0 };
    m[k][t.type === 'in' ? 'inc' : 'out'] += Math.round(t.amount * 100);
  }
  return Object.keys(m).sort().map((k) => ({ k, inc: m[k].inc / 100, out: m[k].out / 100, net: (m[k].inc - m[k].out) / 100 }));
}

/* Text the built-in PDF fonts can't draw (emoji, non-Latin scripts) is rendered as a small image instead. */
function textImage(text, maxWpt, sizePt) {
  const k = 4, c = document.createElement('canvas'), x = c.getContext('2d');
  const font = `${sizePt * k}px system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif`;
  x.font = font;
  let s = text;
  while (s.length > 1 && x.measureText(s).width > maxWpt * k) s = s.slice(0, -2) + '…';
  c.width = Math.ceil(Math.min(x.measureText(s).width, maxWpt * k)) + 2; c.height = Math.ceil(sizePt * k * 1.4);
  x.font = font; x.fillStyle = '#17181C'; x.textBaseline = 'middle';
  x.fillText(s, 0, c.height / 2);
  return { data: c.toDataURL('image/png'), w: c.width / k, h: c.height / k };
}

async function pdf({ rows, label, currency, digits, st }) {
  await need('vendor/jspdf.umd.min.js');
  await need('vendor/jspdf.plugin.autotable.min.js');
  const nf = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const amt = (n) => nf.format(n);
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40;

  // Header band
  doc.setFillColor(...GREEN); doc.rect(0, 0, W, 104, 'F');
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(24); doc.text('Money Report', M, 50);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12); doc.text(label, M, 72);
  doc.setFontSize(9);
  doc.text(`${prettyDate(rows[0].date)} - ${prettyDate(rows.at(-1).date)}  |  ${rows.length} entries  |  Amounts in ${currency}`, M, 88);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('Penny', W - M, 50, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text('Generated ' + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), W - M, 66, { align: 'right' });

  // Summary tiles
  const rate = st.inc ? Math.round((st.net / st.inc) * 100) + '%' : '-';
  const tiles = [['Came in', amt(st.inc), GREEN], ['Went out', amt(st.out), INK], [st.net >= 0 ? 'Kept' : 'Overspent', amt(Math.abs(st.net)), st.net >= 0 ? INK : RED], ['Savings rate', rate, INK]];
  const gap = 10, tw = (W - M * 2 - gap * 3) / 4;
  let y = 124;
  tiles.forEach(([l, v, col], i) => {
    const x = M + i * (tw + gap);
    doc.setFillColor(247, 246, 242); doc.roundedRect(x, y, tw, 58, 8, 8, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED); doc.text(l, x + 12, y + 20);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...col);
    let fs = 15; doc.setFontSize(fs);
    while (doc.getTextWidth(v) > tw - 24 && fs > 8) doc.setFontSize(--fs);
    doc.text(v, x + 12, y + 42);
  });
  y += 58 + 30;

  const heading = (t) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...INK); doc.text(t, M, y); y += 16; };

  // Spending by category — horizontal bars
  if (st.cats.length) {
    heading('Where it went');
    const nameW = 84, valW = 130, barW = W - M * 2 - nameW - valW, top = st.cats[0].total;
    for (const c of st.cats) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...INK); doc.text(c.name, M, y + 9);
      doc.setFillColor(241, 239, 234); doc.roundedRect(M + nameW, y, barW, 11, 5, 5, 'F');
      doc.setFillColor(...hex(c.color)); doc.roundedRect(M + nameW, y, Math.max(11, (c.total / top) * barW), 11, 5, 5, 'F');
      doc.setFont('helvetica', 'bold'); doc.text(amt(c.total), W - M - 34, y + 9, { align: 'right' });
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTED); doc.text(Math.round((c.total / st.out) * 100) + '%', W - M, y + 9, { align: 'right' });
      y += 19;
    }
    y += 16;
  }

  const base = {
    margin: { left: M, right: M, bottom: 50 },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 6, textColor: INK, lineColor: LINE, lineWidth: 0 },
    headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [247, 246, 242], textColor: INK, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 249, 246] },
    showFoot: 'lastPage',
  };

  const ms = monthly(rows);
  if (ms.length > 1) {
    if (y > H - 140) { doc.addPage(); y = 50; }
    heading('Month by month');
    doc.autoTable({
      ...base, startY: y - 4,
      head: [['Month', 'Came in', 'Went out', 'Kept']],
      body: ms.map((m) => [monthLabel(m.k), amt(m.inc), amt(m.out), amt(m.net)]),
      foot: [['Total', amt(st.inc), amt(st.out), amt(st.net)]],
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      didParseCell: (d) => {
        if (d.column.index > 0) d.cell.styles.halign = 'right';
        if (d.section === 'body' && d.column.index === 3 && ms[d.row.index].net < 0) d.cell.styles.textColor = RED;
      },
    });
    y = doc.lastAutoTable.finalY + 30;
  }

  if (y > H - 140) { doc.addPage(); y = 50; }
  heading('Every entry');
  const imgs = {};
  doc.autoTable({
    ...base, startY: y - 4,
    head: [['Date', 'Category', 'Note', 'Came in', 'Went out']],
    body: rows.map((t) => [prettyDate(t.date), t.catName, t.note || '', t.type === 'in' ? amt(t.amount) : '', t.type === 'out' ? amt(t.amount) : '']),
    foot: [['Total', '', '', amt(st.inc), amt(st.out)]],
    columnStyles: { 0: { cellWidth: 72 }, 1: { cellWidth: 82 }, 3: { cellWidth: 86, halign: 'right' }, 4: { cellWidth: 86, halign: 'right' } },
    didParseCell: (d) => {
      if (d.column.index >= 3) d.cell.styles.halign = 'right';
      if (d.section !== 'body') return;
      if (d.column.index === 3) d.cell.styles.textColor = GREEN;
      if (d.column.index === 2 && !plain(d.cell.raw)) { imgs[d.row.index] = d.cell.raw; d.cell.text = ['']; }
    },
    didDrawCell: (d) => {
      if (d.section !== 'body' || d.column.index !== 2 || !imgs[d.row.index]) return;
      try {
        const im = textImage(imgs[d.row.index], d.cell.width - 12, 9);
        doc.addImage(im.data, 'PNG', d.cell.x + 6, d.cell.y + (d.cell.height - im.h) / 2, im.w, im.h);
      } catch {}
    },
  });

  // Footer on every page
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.setDrawColor(...LINE); doc.line(M, H - 34, W - M, H - 34);
    doc.text(`Penny  |  Money Report  |  ${label}`, M, H - 20);
    doc.text(`Page ${i} of ${n}`, W - M, H - 20, { align: 'right' });
  }
  return doc.output('blob');
}

async function xlsx({ rows, label, currency, digits, st }) {
  await need('vendor/exceljs.min.js');
  const wb = new window.ExcelJS.Workbook();
  wb.creator = 'Penny'; wb.created = new Date();
  const fmt = digits ? '#,##0.' + '0'.repeat(digits) : '#,##0';
  const green = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF10A37F' } };
  const soft = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F3EE' } };
  const headRow = (ws, n) => {
    const r = ws.getRow(n); r.height = 22;
    r.eachCell((c) => { c.fill = green; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.alignment = { vertical: 'middle', horizontal: typeof c.value === 'string' && /Came|Went|Kept|Amount|Share/.test(c.value) ? 'right' : 'left' }; });
  };
  const totalRow = (r) => r.eachCell({ includeEmpty: true }, (c) => { c.font = { bold: true }; c.fill = soft; c.border = { top: { style: 'thin', color: { argb: 'FF10A37F' } } }; });

  // Summary
  const s = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
  s.columns = [{ width: 24 }, { width: 18 }, { width: 12 }];
  s.addRow(['Money Report']).font = { bold: true, size: 20, color: { argb: 'FF10A37F' } };
  s.addRow([label]).font = { size: 12, bold: true };
  s.addRow([`${prettyDate(rows[0].date)} - ${prettyDate(rows.at(-1).date)}  ·  ${rows.length} entries  ·  Amounts in ${currency}`]).font = { color: { argb: 'FF6E717A' } };
  s.addRow([]);
  const kv = (k, v, f = fmt, color) => { const r = s.addRow([k, v]); r.getCell(1).font = { color: { argb: 'FF6E717A' } }; r.getCell(2).numFmt = f; r.getCell(2).font = { bold: true, size: 13, color: color ? { argb: color } : undefined }; };
  kv('Came in', st.inc, fmt, 'FF0B8F6C');
  kv('Went out', st.out);
  kv(st.net >= 0 ? 'Kept' : 'Overspent', Math.abs(st.net), fmt, st.net < 0 ? 'FFD63C42' : undefined);
  kv('Savings rate', st.inc ? st.net / st.inc : 0, '0%');
  s.addRow([]);
  if (st.cats.length) {
    s.addRow(['Where it went']).font = { bold: true, size: 13 };
    s.addRow(['Category', 'Amount', 'Share']); headRow(s, s.rowCount);
    for (const c of st.cats) { const r = s.addRow([c.name, c.total, c.total / st.out]); r.getCell(2).numFmt = fmt; r.getCell(3).numFmt = '0%'; r.getCell(1).border = { left: { style: 'thick', color: { argb: 'FF' + c.color.slice(1) } } }; }
    const r = s.addRow(['Total', st.out, 1]); r.getCell(2).numFmt = fmt; r.getCell(3).numFmt = '0%'; totalRow(r);
  }

  // Transactions
  const t = wb.addWorksheet('Entries', { views: [{ state: 'frozen', ySplit: 1 }] });
  t.columns = [{ header: 'Date', width: 14 }, { header: 'Type', width: 11 }, { header: 'Category', width: 16 }, { header: 'Note', width: 34 }, { header: 'Came in', width: 16 }, { header: 'Went out', width: 16 }];
  headRow(t, 1);
  for (const x of rows) {
    const [y, m, d] = x.date.split('-').map(Number);
    const r = t.addRow([new Date(Date.UTC(y, m - 1, d)), x.type === 'in' ? 'Came in' : 'Went out', x.catName, x.note || '', x.type === 'in' ? x.amount : null, x.type === 'out' ? x.amount : null]);
    r.getCell(1).numFmt = 'dd mmm yyyy'; r.getCell(1).alignment = { horizontal: 'left' };
    r.getCell(5).numFmt = fmt; r.getCell(6).numFmt = fmt; r.getCell(5).font = { color: { argb: 'FF0B8F6C' } };
  }
  const last = t.rowCount;
  t.autoFilter = { from: 'A1', to: `F${last}` };
  const tr = t.addRow(['Total', '', '', '', { formula: `SUBTOTAL(109,E2:E${last})`, result: st.inc }, { formula: `SUBTOTAL(109,F2:F${last})`, result: st.out }]);
  tr.getCell(5).numFmt = fmt; tr.getCell(6).numFmt = fmt; totalRow(tr);

  // Monthly
  const ms = monthly(rows);
  const mth = wb.addWorksheet('By month', { views: [{ state: 'frozen', ySplit: 1 }] });
  mth.columns = [{ header: 'Month', width: 20 }, { header: 'Came in', width: 16 }, { header: 'Went out', width: 16 }, { header: 'Kept', width: 16 }];
  headRow(mth, 1);
  for (const m of ms) { const r = mth.addRow([monthLabel(m.k), m.inc, m.out, m.net]); [2, 3, 4].forEach((i) => (r.getCell(i).numFmt = fmt)); if (m.net < 0) r.getCell(4).font = { color: { argb: 'FFD63C42' } }; }
  const ml = mth.rowCount;
  const mr = mth.addRow(['Total', { formula: `SUM(B2:B${ml})`, result: st.inc }, { formula: `SUM(C2:C${ml})`, result: st.out }, { formula: `SUM(D2:D${ml})`, result: st.net }]);
  [2, 3, 4].forEach((i) => (mr.getCell(i).numFmt = fmt)); totalRow(mr);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

window.PennyExport = { pdf, xlsx };
})();
