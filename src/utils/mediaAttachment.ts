/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type KemanAttachmentType = 'image' | 'video' | 'audio';

export interface KemanMediaAttachment {
  mimeType: string;
  data: string;
  name: string;
  type: KemanAttachmentType;
}

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
};

export function normalizeAttachmentMime(file: File): string {
  const raw = (file.type || '').toLowerCase().trim();
  if (raw === 'audio/x-wav' || raw === 'audio/wave') return 'audio/wav';
  if (raw === 'audio/x-m4a' || raw === 'audio/m4a') return 'audio/mp4';
  if (raw === 'audio/mp3') return 'audio/mpeg';
  if (raw.startsWith('image/') || raw.startsWith('video/') || raw.startsWith('audio/')) {
    return raw;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_MIME[ext] || '';
}

export function readChatMediaAttachment(file: File): Promise<KemanMediaAttachment> {
  return new Promise((resolve, reject) => {
    const mimeType = normalizeAttachmentMime(file);
    const type: KemanAttachmentType | null = mimeType.startsWith('audio/')
      ? 'audio'
      : mimeType.startsWith('video/')
        ? 'video'
        : mimeType.startsWith('image/')
          ? 'image'
          : null;

    if (!type) {
      reject(new Error('Format non supporté. Importez une image, un audio (.mp3, .wav, .m4a, .ogg) ou une vidéo.'));
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      reject(new Error('Fichier trop volumineux (max 15 Mo pour l’analyse directe).'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) {
        reject(new Error('Impossible de lire le contenu du fichier.'));
        return;
      }
      resolve({
        mimeType,
        data: base64,
        name: file.name,
        type,
      });
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

export function getDefaultAttachmentPrompt(att: KemanMediaAttachment): string {
  if (att.type === 'audio') {
    return `Analyse cet extrait audio de référence (${att.name}) : identifie les instruments probables, la sonorité (timbre, attaque, résonance, tempo/polyrythmie) et propose une interprétation synesthésique RidiaLArt-Vision.`;
  }
  if (att.type === 'video') {
    return `Analyse cette vidéo de référence (${att.name}) : posture, habillement traditionnel, jeu instrumental et sonorité.`;
  }
  return `Analyse cette image de référence (${att.name}) : posture de jeu, habillement traditionnel (coupe, tissus, ornements), proportions exactes de l'instrument et détails à préserver.`;
}

export function inferSuggestedTitleFromAnalysis(
  replyText: string,
  fallbackPrompt: string,
  attachmentName?: string
): { title: string; category: string } {
  const lower = `${replyText}\n${fallbackPrompt}`.toLowerCase();

  let category = 'axes';
  if (/(kora|sabar|balafon|xalam|tama|riti|instrument|cordes|calebasse|sonorit|timbre|acoustique|rythme)/.test(lower)) {
    category = 'organologie';
  } else if (/(yëre|yere|mbubb|boubou|bazin|manjak|tubëy|tenue|habillement|costume|tissu|broderie)/.test(lower)) {
    category = 'vestimentaire';
  } else if (/(bogolan|terre cuite|motifs géométriques)/.test(lower)) {
    category = 'bogolan';
  } else if (/(attaya|théière|menthe|verre)/.test(lower)) {
    category = 'attaya';
  } else if (/(conte|griot|géwël|taasu|wolof|oralité|proverbe|dicton)/.test(lower)) {
    category = 'contes';
  }

  const explicitTitleMatch = replyText.match(/(?:\*\*)?Titre(?:\s+sugg[ée]r[ée])?(?:\*\*)?\s*[:\-]\s*(.+)/i);
  if (explicitTitleMatch && explicitTitleMatch[1]) {
    const cleaned = explicitTitleMatch[1].replace(/[*_`#"]/g, '').trim().slice(0, 120);
    if (cleaned.length >= 4) {
      return { title: cleaned, category };
    }
  }

  const headingMatch = replyText.match(/^#{1,3}\s+(.+)$/m);
  if (headingMatch && headingMatch[1]) {
    const cleaned = headingMatch[1].replace(/[*_`#"]/g, '').trim().slice(0, 120);
    if (cleaned.length >= 4 && !/^(analyse|réponse|introduction)/i.test(cleaned)) {
      return { title: cleaned, category };
    }
  }

  if (attachmentName) {
    const base = attachmentName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (base && !/^(image|audio|video|img|vid)[_ ]?[a-f0-9]+$/i.test(base)) {
      return { title: `Référence : ${base.slice(0, 90)}`, category };
    }
  }

  const firstMeaningfulLine = replyText
    .split('\n')
    .map((line) => line.replace(/[*_`#>-]/g, '').trim())
    .find((line) => line.length >= 12 && !line.startsWith('```'));

  const fallbackSource = firstMeaningfulLine || fallbackPrompt || 'Analyse Keman AI';
  return {
    title: fallbackSource.slice(0, 90),
    category,
  };
}
