import type { Report } from './management-reports';
export async function generateReportFile(reports: Report[], format: 'pdf' | 'xlsx') {
  const stamp = new Date().toISOString();
  if (format === 'pdf') {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
    reports.forEach((r, i) => {
      if (i) doc.addPage();
      doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(r.title, 10, 13);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(`Room Repair Radar | Exported ${stamp} | ${r.rows.length} records`, 10, 20);
      autoTable(doc, { head: [r.headers], body: r.rows.length ? r.rows : [r.headers.map((_, index) => index === 0 ? 'No records' : '')], startY: 25, margin: { left: 10, right: 10, bottom: 15 }, styles: { font: 'helvetica', fontSize: r.headers.length > 10 ? 6 : 8, cellPadding: 2, overflow: 'linebreak' }, horizontalPageBreak: r.headers.length > 10, horizontalPageBreakRepeat: 0, didDrawPage: () => { doc.setFontSize(8); doc.text(`Page ${doc.getNumberOfPages()}`, 10, 204); } });
    });
    return doc.output('blob');
  }
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  for (const r of reports) {
    const sheet = XLSX.utils.aoa_to_sheet([[r.title], [`Exported ${stamp}`], [], r.headers, ...r.rows]);
    sheet['!cols'] = r.headers.map((h, i) => ({ wch: Math.min(48, Math.max(16, h.length + 2, ...r.rows.slice(0, 100).map(row => String(row[i] ?? '').length + 2))) }));
    sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ r: 3, c: 0 }, { r: Math.max(3, r.rows.length + 3), c: r.headers.length - 1 }) };
    if (r.valueFormula) {
      const f = r.valueFormula;
      r.rows.forEach((row, i) => { const address = XLSX.utils.encode_cell({ r: i + 4, c: f.total }); sheet[address] = { t: 'n', f: `${XLSX.utils.encode_cell({ r: i + 4, c: f.stock })}*${XLSX.utils.encode_cell({ r: i + 4, c: f.price })}`, v: Number(row[f.total]), z: '#,##0.00' }; });
    }
    XLSX.utils.book_append_sheet(workbook, sheet, r.title.replace(/[\[\]:*?/\\]/g, '').slice(0, 31));
  }
  return new Blob([XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export async function deliverReport(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if ((e as DOMException).name === 'AbortError') return; } }
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}