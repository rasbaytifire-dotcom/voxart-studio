export interface TextVersionSnapshot {
  id: string;
  textId: string;
  title: string;
  content: string;
  savedAt: string;
  note?: string;
}

const STORAGE_KEY = 'voxart_text_version_history_v1';
const MAX_VERSIONS_PER_TEXT = 12;
const MAX_TOTAL_TEXTS = 60;

type HistoryMap = Record<string, TextVersionSnapshot[]>;

function readMap(): HistoryMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as HistoryMap) : {};
  } catch {
    return {};
  }
}

function writeMap(map: HistoryMap): void {
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_TOTAL_TEXTS) {
      keys
        .sort((a, b) => {
          const la = map[a]?.[0]?.savedAt || '';
          const lb = map[b]?.[0]?.savedAt || '';
          return la.localeCompare(lb);
        })
        .slice(0, keys.length - MAX_TOTAL_TEXTS)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // quota safe
  }
}

export function makeTextVersionKey(projectName: string, textId: string | number): string {
  return `${projectName}::${textId}`;
}

export function recordTextVersion(
  projectName: string,
  textId: string | number,
  title: string,
  content: string,
  note?: string
): TextVersionSnapshot[] {
  const key = makeTextVersionKey(projectName, textId);
  const map = readMap();
  const list = Array.isArray(map[key]) ? [...map[key]] : [];

  // Skip exact duplicate of the latest snapshot
  if (list.length > 0 && list[0].content === content && list[0].title === title) {
    return list;
  }

  const snap: TextVersionSnapshot = {
    id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    textId: String(textId),
    title,
    content,
    savedAt: new Date().toISOString(),
    note,
  };

  const next = [snap, ...list].slice(0, MAX_VERSIONS_PER_TEXT);
  map[key] = next;
  writeMap(map);
  return next;
}

export function getTextVersions(projectName: string, textId: string | number): TextVersionSnapshot[] {
  const key = makeTextVersionKey(projectName, textId);
  const map = readMap();
  return Array.isArray(map[key]) ? map[key] : [];
}

export function deleteTextVersion(
  projectName: string,
  textId: string | number,
  snapshotId: string
): TextVersionSnapshot[] {
  const key = makeTextVersionKey(projectName, textId);
  const map = readMap();
  const next = (map[key] || []).filter((s) => s.id !== snapshotId);
  map[key] = next;
  writeMap(map);
  return next;
}
