// A felhasználó könyvtára: kedvelések, saját listák, mentett albumok/listák
import { create } from 'zustand';
import { ApiError, del, get, patch, post, put } from '../lib/api';
import type { SharedPlaylist, UserPlaylist } from '../types';

interface SaveRow { kind: 'album' | 'playlist'; ref_id: number }
interface State {
  loaded: boolean;
  likes: number[];
  likedSet: Set<number>;
  playlists: UserPlaylist[];
  shared: SharedPlaylist[];
  saves: SaveRow[];
  load: () => Promise<void>;
  loadShared: () => Promise<void>;
  loadPlaylists: () => Promise<void>;
  reset: () => void;
  toggleLike: (id: number) => Promise<void>;
  isSaved: (kind: 'album' | 'playlist', id: number) => boolean;
  toggleSave: (kind: 'album' | 'playlist', id: number) => Promise<void>;
  createPlaylist: (name: string) => Promise<UserPlaylist>;
  addToPlaylist: (pid: number, trackId: number) => Promise<void>;
  removeFromPlaylist: (pid: number, trackId: number) => Promise<void>;
  deletePlaylist: (pid: number) => Promise<void>;
  renamePlaylist: (pid: number, name: string) => Promise<void>;
}

async function allLikes(): Promise<number[]> {
  const out: number[] = [];
  for (let off = 0; off < 20000; off += 200) {
    const rows = await get<{ track_id: number }[]>(`/v1/me/likes?limit=200&offset=${off}`);
    out.push(...rows.map((r) => r.track_id));
    if (rows.length < 200) break;
  }
  return out;
}

export const useLibrary = create<State>((set, getS) => ({
  loaded: false, likes: [], likedSet: new Set(), playlists: [], shared: [], saves: [],
  load: async () => {
    try {
      const [likes, playlists, saves, shared] = await Promise.all([
        allLikes(),
        get<UserPlaylist[]>('/v1/me/playlists'),
        get<SaveRow[]>('/v1/me/saves'),
        get<SharedPlaylist[]>('/v1/me/playlists/shared').catch(() => [] as SharedPlaylist[]),
      ]);
      set({ loaded: true, likes, likedSet: new Set(likes), playlists, saves, shared });
    } catch (e) { if (!(e instanceof ApiError)) throw e; }
  },
  loadShared: async () => { try { set({ shared: await get<SharedPlaylist[]>('/v1/me/playlists/shared') }); } catch { /* */ } },
  loadPlaylists: async () => { try { set({ playlists: await get<UserPlaylist[]>('/v1/me/playlists') }); } catch { /* */ } },
  reset: () => set({ loaded: false, likes: [], likedSet: new Set(), playlists: [], shared: [], saves: [] }),
  toggleLike: async (id) => {
    const was = getS().likedSet.has(id);
    const likes = was ? getS().likes.filter((x) => x !== id) : [id, ...getS().likes];
    set({ likes, likedSet: new Set(likes) }); // azonnali visszajelzés
    try { if (was) await del(`/v1/me/likes/${id}`); else await put(`/v1/me/likes/${id}`); }
    catch (e) {
      const back = was ? [id, ...getS().likes] : getS().likes.filter((x) => x !== id);
      set({ likes: back, likedSet: new Set(back) });
      throw e;
    }
  },
  isSaved: (kind, id) => getS().saves.some((s) => s.kind === kind && s.ref_id === id),
  toggleSave: async (kind, id) => {
    const was = getS().isSaved(kind, id);
    if (was) await del(`/v1/me/saves/${kind}/${id}`); else await put(`/v1/me/saves/${kind}/${id}`);
    set({ saves: was ? getS().saves.filter((s) => !(s.kind === kind && s.ref_id === id)) : [{ kind, ref_id: id }, ...getS().saves] });
  },
  createPlaylist: async (name) => {
    const r = await post<{ id: number; name: string }>('/v1/me/playlists', { name });
    const pl: UserPlaylist = { id: r.id, name: r.name, tracks: 0 };
    set({ playlists: [pl, ...getS().playlists] });
    return pl;
  },
  addToPlaylist: async (pid, trackId) => {
    await post(`/v1/me/playlists/${pid}/tracks`, { track_id: trackId });
    set({ playlists: getS().playlists.map((p) => (p.id === pid ? { ...p, tracks: (p.tracks ?? 0) + 1 } : p)) });
  },
  removeFromPlaylist: async (pid, trackId) => {
    await del(`/v1/me/playlists/${pid}/tracks/${trackId}`);
    set({ playlists: getS().playlists.map((p) => (p.id === pid ? { ...p, tracks: Math.max(0, (p.tracks ?? 1) - 1) } : p)) });
  },
  renamePlaylist: async (pid, name) => {
    await patch(`/v1/me/playlists/${pid}`, { name });
    set({ playlists: getS().playlists.map((p) => (p.id === pid ? { ...p, name } : p)) });
  },
  deletePlaylist: async (pid) => {
    await del(`/v1/me/playlists/${pid}`);
    set({ playlists: getS().playlists.filter((p) => p.id !== pid) });
  },
}));
