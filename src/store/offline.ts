// Offline gyorsítótár állapota: a natív modul a lemezen tárolja a hangfájlokat, itt a hozzájuk tartozó számadatok (cím, előadó…)
// élnek, hogy internet nélkül is megjeleníthető és lejátszható legyen a lista.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearNativeCache, nativeCacheStats } from '../lib/engine';
import { useSettings } from './settings';
import type { Track } from '../types';

const KEY = 'luno.offline.v1';
type Entry = Track & { seen: number };

interface State {
  meta: Record<string, Entry>;
  ids: number[];
  bytes: number;
  loaded: boolean;
  load: () => Promise<void>;
  note: (t: Track) => void;
  refresh: () => void;
  clear: () => void;
  tracks: () => Track[];
}

let timer: ReturnType<typeof setTimeout> | null = null;
const saveSoon = () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { void AsyncStorage.setItem(KEY, JSON.stringify(useOffline.getState().meta)).catch(() => {}); }, 800);
};

export const useOffline = create<State>((set, get) => ({
  meta: {}, ids: [], bytes: 0, loaded: false,
  load: async () => {
    try { const raw = await AsyncStorage.getItem(KEY); if (raw) set({ meta: JSON.parse(raw) as Record<string, Entry> }); } catch { /* üres */ }
    get().refresh();
    set({ loaded: true });
  },
  // minden elindított szám adatát megjegyezzük (ha a gyorsítótár be van kapcsolva); a fájl a letöltés végén kerül a lemezre
  note: (t) => {
    if (!useSettings.getState().cacheEnabled || typeof t.id !== 'number') return;
    set((s) => ({ meta: { ...s.meta, [t.id]: { ...t, seen: Date.now() } } }));
    saveSoon();
  },
  refresh: () => {
    const { ids, bytes } = nativeCacheStats();
    const have = new Set(ids), old = Date.now() - 10 * 60_000;
    const meta = get().meta;
    const kept: Record<string, Entry> = {};
    for (const [k, e] of Object.entries(meta)) if (have.has(e.id) || e.seen > old) kept[k] = e;   // ami már nincs a lemezen (kitörölte a rendszer / limit), eldobjuk
    const changed = Object.keys(kept).length !== Object.keys(meta).length;
    set({ ids, bytes, ...(changed ? { meta: kept } : {}) });
    if (changed) saveSoon();
  },
  clear: () => {
    clearNativeCache();
    set({ meta: {}, ids: [], bytes: 0 });
    void AsyncStorage.removeItem(KEY).catch(() => {});
  },
  tracks: () => {
    const have = new Set(get().ids);
    return Object.values(get().meta).filter((e) => have.has(e.id)).sort((a, b) => b.seen - a.seen).map(({ seen: _s, ...t }) => t);
  },
}));
