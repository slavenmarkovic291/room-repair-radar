import type { Table } from "./plan";

const safe = (s: string) => s.replace(/[^\wäöüÄÖÜß\- ]+/g, "").trim().replace(/\s+/g, "_");

async function deliver(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch {
      /* fall back to download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function exportPdf(t: Table) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const wide = t.head.length > 9;
  const doc = new jsPDF({ orientation: t.head.length > 5 ? "landscape" : "portrait", format: t.head.length > 20 ? "a3" : "a4" });
  doc.setFontSize(14);
  doc.text(t.title, 10, 12);
  autoTable(doc, {
    head: [t.head],
    body: t.body,
    startY: 17,
    styles: { fontSize: wide ? (t.head.length > 20 ? 6 : 7) : 9, cellPadding: 1.5 },
    headStyles: { fillColor: [33, 44, 72] },
    columnStyles: { 0: { fontStyle: "bold" } },
    margin: { left: 8, right: 8 },
  });
  await deliver(doc.output("blob"), `${safe(t.title)}.pdf`);
}

export async function exportExcel(t: Table) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([[t.title], [], t.head, ...t.body]);
  ws["!cols"] = t.head.map((_, i) => ({ wch: i === 0 ? 22 : 14 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Shift Plan");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  await deliver(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safe(t.title)}.xlsx`);
}

export async function exportPng(node: HTMLElement, title: string) {
  const { toBlob } = await import("html-to-image");
  const blob = await toBlob(node, {
    pixelRatio: 2,
    backgroundColor: getComputedStyle(document.body).backgroundColor,
    width: node.scrollWidth,
    height: node.scrollHeight,
    style: { overflow: "visible", maxHeight: "none", width: `${node.scrollWidth}px` },
  });
  if (blob) await deliver(blob, `${safe(title)}.png`);
}
