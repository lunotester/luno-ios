// A Luno katalógus (főoldal): friss számok, albumok, előadók, közös listák + napi mixek
import { create } from 'zustand';
import { get } from '../lib/api';
import { daySeed, seeded, shuffle } from '../lib/format';
import type { CatAlbum, CatArtist, CatPlaylist, Mix, Track } from '../types';

interface State {
  status: 'idle' | 'loading' | 'ready' | 'error';
  tracks: Track[];
  albums: CatAlbum[];
  artists: CatArtist[];
  playlists: CatPlaylist[];
  saved: CatAlbum[];
  mixes: Mix[];
  load: (force?: boolean) => Promise<void>;
}

async function pages<T>(path: string, max: number): Promise<T[]> {
  const out: T[] = [];
  for (let off = 0; off < max; off += 100) {
    const part = await get<T[]>(`${path}${path.includes('?') ? '&' : '?'}limit=100&offset=${off}`);
    out.push(...part);
    if (part.length < 100) break;
  }
  return out;
}

export function buildMixes(tracks: Track[], count = 6): Mix[] {
  if (tracks.length < 4) return [];
  const rnd = seeded(daySeed());
  const by = new Map<string, Track[]>();
  for (const t of tracks) { const k = t.artists[0]?.name || '?'; (by.get(k) || by.set(k, []).get(k)!).push(t); }
  const groups = shuffle([...by.entries()], rnd).sort((a, b) => b[1].length - a[1].length);
  const n = Math.max(1, Math.min(count, Math.floor(tracks.length / 6)));
  const buckets: { artists: string[]; tracks: Track[] }[] = Array.from({ length: n }, () => ({ artists: [], tracks: [] }));
  groups.forEach(([name, list], i) => { const b = buckets[i % n]; b.artists.push(name); b.tracks.push(...list); });
  return buckets.map((b, i) => {
    let list = shuffle(b.tracks, rnd);
    if (list.length < 20) list = [...list, ...shuffle(tracks.filter((t) => !list.includes(t)), rnd).slice(0, 20 - list.length)];
    return { n: i + 1, tracks: list.slice(0, 50), artists: b.artists.slice(0, 6), cover: list.find((t) => t.cover_url)?.cover_url || null };
  });
}

export const useCatalog = create<State>((set, getS) => ({
  status: 'idle', tracks: [], albums: [], artists: [], playlists: [], saved: [], mixes: [],
  load: async (force) => {
    if (!force && (getS().status === 'loading' || getS().status === 'ready')) return;
    set({ status: 'loading' });
    try {
      const [tracks, albums, artists, playlists, saved] = await Promise.all([
        pages<Track>('/v1/tracks', 500),
        get<CatAlbum[]>('/v1/albums?limit=60'),
        get<CatArtist[]>('/v1/artists?limit=100'),
        get<CatPlaylist[]>('/v1/playlists').catch(() => [] as CatPlaylist[]),
        get<CatAlbum[]>('/v1/charts/saved').catch(() => [] as CatAlbum[]),
      ]);
      set({ status: 'ready', tracks, albums, artists: artists.filter((a) => a.track_count > 0), playlists, saved, mixes: buildMixes(tracks) });
    } catch {
      set({ status: 'error' });
    }
  },
}));
