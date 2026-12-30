import { jsPDF } from 'jspdf';
import studioLogo from '../assets/images/voxart_logo_1791875178885.jpg';
import { triggerSafeDownload } from './audioExport';

export interface PdfTextDocumentItem {
  id: string | number;
  title: string;
  content: string;
  projectName: string;
  typeLabel?: string;
  createdAt?: string;
}

export interface ExportTextsPdfOptions {
  documentTitle?: string;
  subtitle?: string;
  items: PdfTextDocumentItem[];
  filename?: string;
  includeToc?: boolean;
  skipDownload?: boolean;
}

/**
 * Normalizes characters outside WinAnsi / Latin-1 range so jsPDF's built-in
 * Helvetica font renders French accents, punctuation, and symbols cleanly.
 */
function sanitizePdfText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[’‘‚]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/•/g, '-')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .trimEnd();
}

function formatDateFr(iso?: string): string {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString('fr-FR');
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(studioLogo);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function inferTypeLabel(item: PdfTextDocumentItem): string {
  if (item.typeLabel) return item.typeLabel;
  if (
    /\.srt$/i.test(item.title) ||
    /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(item.content)
  ) {
    return 'Sous-titres SRT';
  }
  if (/prompt/i.test(item.title)) return 'Prompt';
  if (/po[eè]me|slam/i.test(item.title)) return 'Poème / Slam';
  return 'Script / Écrit';
}

function slugifyFileName(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return cleaned || 'VoxArt_Textes';
}

export async function exportTextsToStructuredPdf(
  options: ExportTextsPdfOptions
): Promise<{ blob: Blob; filename: string }> {
  const items = options.items.filter((i) => i && (i.content?.trim() || i.title?.trim()));
  if (items.length === 0) {
    throw new Error('Aucun fichier texte à exporter.');
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  const topY = 30;
  const bottomY = pageH - 18;

  const logoDataUrl = await loadLogoDataUrl();
  const exportDateStr = formatDateFr();
  const docTitle = sanitizePdfText(
    options.documentTitle ||
      (items.length === 1 ? items[0].title : 'Recueil de textes - VoxArt Studio')
  );
  const subtitle = sanitizePdfText(
    options.subtitle ||
      (items.length === 1
        ? `Projet : ${items[0].projectName}`
        : `${items.length} documents · Studio RidiaLArt-Vision`)
  );

  const drawHeader = () => {
    // Dark obsidian header band
    doc.setFillColor(24, 24, 37);
    doc.rect(0, 0, pageW, 20, 'F');
    // Gold accent stripe
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 20, pageW, 1.2, 'F');

    let textStartX = marginX;
    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'JPEG', marginX, 3.5, 13, 13);
        textStartX = marginX + 16;
      } catch {
        textStartX = marginX;
      }
    }

    doc.setTextColor(251, 191, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('STUDIO RIDIALART-VISION', textStartX, 9.5);

    doc.setTextColor(205, 214, 244);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('VoxArt Studio  |  Keman AI', textStartX, 14.5);

    doc.setTextColor(166, 173, 200);
    doc.setFontSize(7.5);
    doc.text(exportDateStr, pageW - marginX, 11.5, { align: 'right' });
  };

  const drawFooter = (pageNum: number, totalPages: number) => {
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.35);
    doc.line(marginX, pageH - 12, pageW - marginX, pageH - 12);

    doc.setTextColor(120, 126, 145);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Studio RidiaLArt-Vision  -  VoxArt Studio', marginX, pageH - 7.5);
    doc.text(`Page ${pageNum} / ${totalPages}`, pageW - marginX, pageH - 7.5, {
      align: 'right',
    });
  };

  let cursorY = topY;

  // Title Block on Page 1
  doc.setFillColor(245, 245, 250);
  doc.roundedRect(marginX, cursorY - 2, contentW, 24, 3, 3, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.9);
  doc.line(marginX, cursorY - 2, marginX, cursorY + 22);

  doc.setTextColor(24, 24, 37);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(docTitle, contentW - 10).slice(0, 2);
  doc.text(titleLines, marginX + 5, cursorY + 6.5);

  doc.setTextColor(95, 100, 120);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(subtitle, marginX + 5, cursorY + 17.5);

  cursorY += 32;

  // Reserve TOC page if multiple documents
  const shouldIncludeToc = options.includeToc !== false && items.length > 1;
  const tocPageIndex = 1;
  const tocStartY = cursorY;
  const itemStartPages: number[] = [];

  if (shouldIncludeToc) {
    doc.addPage();
    cursorY = topY;
  }

  // Render each text item
  items.forEach((item, idx) => {
    const typeLabel = sanitizePdfText(inferTypeLabel(item));
    const itemTitle = sanitizePdfText(item.title || `Document ${idx + 1}`);
    const itemProject = sanitizePdfText(item.projectName || 'Sans projet');
    const itemDate = formatDateFr(item.createdAt);
    const isSrt = typeLabel.toLowerCase().includes('srt');

    if (idx > 0 && cursorY > bottomY - 40) {
      doc.addPage();
      cursorY = topY;
    } else if (idx > 0) {
      cursorY += 6;
    }

    itemStartPages.push(doc.getNumberOfPages());

    // Section header badge
    doc.setFillColor(30, 30, 46);
    doc.roundedRect(marginX, cursorY, contentW, 14, 2, 2, 'F');

    doc.setTextColor(251, 191, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(`${String(idx + 1).padStart(2, '0')}  |  ${typeLabel.toUpperCase()}`, marginX + 4, cursorY + 4.8);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const secTitle = doc.splitTextToSize(itemTitle, contentW - 55)[0] || itemTitle;
    doc.text(secTitle, marginX + 4, cursorY + 10.6);

    doc.setTextColor(186, 194, 222);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const metaRight = itemDate ? `${itemProject} · ${itemDate}` : itemProject;
    doc.text(doc.splitTextToSize(metaRight, 52)[0] || itemProject, pageW - marginX - 4, cursorY + 10.6, {
      align: 'right',
    });

    cursorY += 20;

    // Body content
    const bodyText = sanitizePdfText(item.content || '');
    doc.setTextColor(35, 38, 52);
    doc.setFont(isSrt ? 'courier' : 'helvetica', 'normal');
    doc.setFontSize(isSrt ? 8.8 : 10);
    const lineHeight = isSrt ? 4.4 : 5.2;

    const paragraphs = bodyText.split('\n');
    for (const para of paragraphs) {
      if (!para.trim()) {
        cursorY += lineHeight * 0.65;
        if (cursorY > bottomY) {
          doc.addPage();
          cursorY = topY;
        }
        continue;
      }
      const wrapped = doc.splitTextToSize(para, contentW);
      for (const line of wrapped) {
        if (cursorY + lineHeight > bottomY) {
          doc.addPage();
          cursorY = topY;
        }
        doc.text(line, marginX, cursorY);
        cursorY += lineHeight;
      }
    }

    cursorY += 6;
  });

  // Fill Table of Contents on page 1 if multi-doc
  if (shouldIncludeToc) {
    doc.setPage(tocPageIndex);
    let ty = tocStartY;
    doc.setTextColor(24, 24, 37);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text('SOMMAIRE', marginX, ty);
    ty += 3;
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.5);
    doc.line(marginX, ty, marginX + 26, ty);
    ty += 7;

    items.forEach((item, idx) => {
      if (ty > bottomY - 8) return; // keep TOC tidy on page 1
      const titleLine = sanitizePdfText(item.title || `Document ${idx + 1}`);
      const typeLabel = sanitizePdfText(inferTypeLabel(item));
      const pNum = itemStartPages[idx] || 2;

      doc.setTextColor(245, 158, 11);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`${String(idx + 1).padStart(2, '0')}.`, marginX, ty);

      doc.setTextColor(35, 38, 52);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      const shortTitle = doc.splitTextToSize(titleLine, contentW - 55)[0] || titleLine;
      doc.text(shortTitle, marginX + 8, ty);

      doc.setTextColor(120, 126, 145);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`${typeLabel}  ·  ${sanitizePdfText(item.projectName || '')}`, marginX + 8, ty + 4.1);

      doc.setTextColor(24, 24, 37);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`p. ${pNum}`, pageW - marginX, ty + 1.5, { align: 'right' });

      doc.setDrawColor(230, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, ty + 6.3, pageW - marginX, ty + 6.3);
      ty += 10.5;
    });
  }

  // Stamp branded header and footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeader();
    drawFooter(p, totalPages);
  }

  const blob = doc.output('blob');
  const outName = options.filename
    ? options.filename.endsWith('.pdf')
      ? options.filename
      : `${options.filename}.pdf`
    : `${slugifyFileName(
        items.length === 1 ? items[0].title : options.documentTitle || 'RidiaLArt_Vision_Textes'
      )}.pdf`;

  if (!options.skipDownload) {
    await triggerSafeDownload(blob, outName);
  }
  return { blob, filename: outName };
}
