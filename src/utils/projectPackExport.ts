import JSZip from 'jszip';
import { LibraryProjectData } from '../types/media';
import { readSourceUrlToArrayBuffer, triggerSafeDownload } from './audioExport';
import { exportTextsToStructuredPdf } from './pdfExport';

function safeSlug(raw: string): string {
  const cleaned = (raw || 'Projet')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '_')
    .trim();
  return cleaned.slice(0, 60) || 'Projet';
}

function guessExtFromMime(mime: string, fallback: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('mp3') || m.includes('mpeg')) return '.mp3';
  if (m.includes('m4a') || m.includes('aac') || m.includes('audio/mp4')) return '.m4a';
  if (m.includes('wav')) return '.wav';
  if (m.includes('ogg')) return '.ogg';
  if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
  if (m.includes('webp')) return '.webp';
  if (m.includes('png')) return '.png';
  if (m.includes('webm')) return '.webm';
  if (m.includes('video/mp4')) return '.mp4';
  return fallback;
}

function ensureExt(name: string, ext: string): string {
  const clean = safeSlug(name.replace(/\.[^/.]+$/, ''));
  const existing = name.match(/\.[a-z0-9]{2,5}$/i);
  return existing ? `${clean}${existing[0].toLowerCase()}` : `${clean}${ext}`;
}

export async function exportProjectDeliverablePack(
  projectName: string,
  data: LibraryProjectData
): Promise<{ filename: string; fileCount: number }> {
  const zip = new JSZip();
  const rootName = `Pack_${safeSlug(projectName)}`;
  const root = zip.folder(rootName) || zip;

  const texts = data.texts || [];
  const audios = data.audios || [];
  const images = data.images || [];
  const videos = data.videos || [];
  let fileCount = 0;

  // 1. Branded Studio RidiaLArt-Vision PDF dossier
  if (texts.length > 0) {
    try {
      const { blob } = await exportTextsToStructuredPdf({
        documentTitle: projectName,
        subtitle: `Pack Projet Prêt à Livrer · ${texts.length} texte(s) · ${audios.length} audio(s) · ${images.length} visuel(s)`,
        items: texts.map((t) => ({
          id: t.id,
          title: t.name,
          content: t.content,
          projectName,
          createdAt: t.createdAt,
        })),
        includeToc: texts.length > 1,
        skipDownload: true,
      });
      root.file('00_Dossier_RidiaLArt_Vision.pdf', blob);
      fileCount += 1;
    } catch {
      // Continue packing remaining files even if PDF fails
    }
  }

  // 2. Audios
  if (audios.length > 0) {
    const audioDir = root.folder('01_Audios');
    for (let i = 0; i < audios.length; i++) {
      const item = audios[i];
      try {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(item.data);
        const ext = guessExtFromMime(mimeType, '.mp3');
        const fileName = `${String(i + 1).padStart(2, '0')}_${ensureExt(item.name, ext)}`;
        audioDir?.file(fileName, buffer);
        fileCount += 1;
      } catch {
        // skip unreadable source
      }
    }
  }

  // 3. Individual Text & SRT files
  if (texts.length > 0) {
    const textDir = root.folder('02_Textes_et_SRT');
    texts.forEach((t, i) => {
      const isSrt =
        /\.srt$/i.test(t.name) ||
        /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(t.content || '');
      const fileName = `${String(i + 1).padStart(2, '0')}_${ensureExt(t.name, isSrt ? '.srt' : '.txt')}`;
      textDir?.file(fileName, t.content || '');
      fileCount += 1;
    });
  }

  // 4. Visuals / Cover Art
  if (images.length > 0) {
    const imgDir = root.folder('03_Visuels');
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      try {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(img.data);
        const ext = guessExtFromMime(mimeType, '.jpg');
        const fileName = `${String(i + 1).padStart(2, '0')}_${ensureExt(img.name, ext)}`;
        imgDir?.file(fileName, buffer);
        fileCount += 1;
      } catch {
        // skip unreadable image
      }
    }
  }

  // 5. Videos (only include <= 60MB total per video to keep pack shareable)
  if (videos.length > 0) {
    const vidDir = root.folder('04_Videos');
    for (let i = 0; i < videos.length; i++) {
      const vid = videos[i];
      try {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(vid.data);
        if (buffer.byteLength <= 60 * 1024 * 1024) {
          const ext = guessExtFromMime(mimeType, '.mp4');
          const fileName = `${String(i + 1).padStart(2, '0')}_${ensureExt(vid.name, ext)}`;
          vidDir?.file(fileName, buffer);
          fileCount += 1;
        }
      } catch {
        // skip unreachable video
      }
    }
  }

  // 6. LISEZ-MOI summary sheet
  const readme = [
    '====================================================',
    '  STUDIO RIDIALART-VISION  —  PACK PROJET LIVRABLE  ',
    '====================================================',
    '',
    `Projet : ${projectName}`,
    `Dossier : ${data.folderPath || 'Racine'}`,
    `Date d'export : ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}`,
    '',
    'CONTENU DU PACK :',
    texts.length > 0 ? `- 00_Dossier_RidiaLArt_Vision.pdf (Dossier PDF structuré avec sommaire)` : null,
    audios.length > 0 ? `- 01_Audios/ (${audios.length} fichier(s) audio)` : null,
    texts.length > 0 ? `- 02_Textes_et_SRT/ (${texts.length} texte(s) / sous-titres)` : null,
    images.length > 0 ? `- 03_Visuels/ (${images.length} image(s) / couverture)` : null,
    videos.length > 0 ? `- 04_Videos/ (${videos.length} vidéo(s))` : null,
    '',
    'Généré hors-ligne avec VoxArt Studio · Keman AI',
  ]
    .filter((l) => l !== null)
    .join('\n');

  root.file('LISEZ-MOI.txt', readme);
  fileCount += 1;

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const zipFilename = `${rootName}_RidiaLArt_Vision.zip`;
  await triggerSafeDownload(zipBlob, zipFilename);
  return { filename: zipFilename, fileCount };
}
