// Dalszöveg: a szerver feldolgozott JSON-t ad (sorok + szavak mp-es időzítéssel) – az asztali app logikája alapján
import { get } from './api';

export type Sync = 'word' | 'line' | 'plain';
export interface Word { t: number; e: number; w: string }
export interface Line { t: number; e: number; text: string; words: Word[] }
export interface Lyrics { sync: Sync; source: string; lines: Line[] }
interface Raw { sync: Sync; source: string; lines: { t?: number; e?: number | null; text: string; words?: { t: number; e: number | null; w: string }[] }[] }

const cache = new Map<number, Promise<Lyrics | null>>();
export function getLyrics(id: number): Promise<Lyrics | null> {
  if (!cache.has(id)) {
    cache.set(id, get<Raw>(`/v1/tracks/${id}/lyrics`).then(normalize).catch((e) => { if (e?.status !== 404) cache.delete(id); return null; }));
  }
  return cache.get(id)!;
}

function normalize(r: Raw): Lyrics | null {
  if (!r?.lines?.length) return null;
  if (r.sync === 'plain') return { sync: 'plain', source: r.source, lines: r.lines.map((l) => ({ t: 0, e: 0, text: l.text, words: [] })) };
  const lines: Line[] = r.lines.filter((l) => l.text).map((l, i, arr) => {
    const t = l.t ?? 0, e = l.e ?? arr[i + 1]?.t ?? t + 4;
    let words: Word[];
    if (r.sync === 'line') words = [{ t, e, w: l.text }];
    else if (l.words?.length) words = l.words.map((w, j) => ({ t: w.t, e: w.e ?? l.words![j + 1]?.t ?? e, w: w.w }));
    else {
      const ws = l.text.split(/\s+/), total = ws.reduce((a, w) => a + w.length + 1, 0);
      let c = t;
      words = ws.map((w) => { const d = ((w.length + 1) / total) * (e - t); const o = { t: c, e: c + d, w }; c += d; return o; });
    }
    return { t, e, text: l.text, words };
  });
  return { sync: r.sync, source: r.source, lines };
}

export const currentLine = (lines: Line[], time: number) => {
  let lo = 0, hi = lines.length - 1, c = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (lines[m].t - 0.05 <= time) { c = m; lo = m + 1; } else hi = m - 1;
  }
  return c;
};
