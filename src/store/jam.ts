// Jam: közös zenehallgatás (ugyanaz a protokoll, mint az asztali appban). A házigazda lejátszását a tagok követik;
// az állapotot a szerver tartja, ~2 mp-es lekérdezéssel. Host: feltölti a lejátszó állapotát. Tag: alkalmazza a kapottat.
import { create } from 'zustand';
import { ApiError, get, post, put } from '../lib/api';
import { t } from '../lib/i18n';
import { usePlayer } from './player';
import { toast } from './ui';
import type { Track } from '../types';

export interface JamMember { id: number; name: string; username: string; avatar_url: string | null; host: boolean }
export interface JamState { tid: number | null; playing: boolean; pos: number; at: number; queue: number[] }
export interface JamView { code: string; public: boolean; host: boolean; host_id: number; rev: number; now: number; max: number; state: JamState | null; members: JamMember[] }

interface JamStore {
  jam: JamView | null;
  busy: boolean;
  start: (pub: boolean) => Promise<void>;
  join: (codeOrLink: string) => Promise<boolean>;
  leave: () => Promise<void>;
}

// meghívó-link / kód -> a 8 karakteres kód (vagy null)
export const parseJamCode = (raw: string) => {
  const s = raw.trim().toUpperCase();
  const m = /(?:\/JAM\/|JAM\/)([A-Z2-9]{8})\b/.exec(s) || /^([A-Z2-9]{8})$/.exec(s);
  return m ? m[1] : null;
};
export const jamLink = (server: string, code: string) => `${server.replace(/\/+$/, '')}/jam/${code}`;

const cache = new Map<number, Track>();
async function tracksFor(ids: number[]): Promise<Track[]> {
  const missing = ids.filter((i) => !cache.has(i));
  for (let i = 0; i < missing.length; i += 100) {
    for (const tr of await get<Track[]>(`/v1/tracks?ids=${missing.slice(i, i + 100).join(',')}`)) cache.set(tr.id, tr);
  }
  if (cache.size > 800) for (const k of [...cache.keys()].slice(0, 300)) cache.delete(k);
  return ids.map((i) => cache.get(i)).filter(Boolean) as Track[];
}

const errText = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.offline) return t('err.offline');
    if (e.code === 'jam_ended') return t('jam.ended');
    if (e.code === 'jam_full') return t('jam.full');
    if (e.code === 'unauthorized') return t('err.unauthorized');
  }
  return t('err.generic');
};

export const useJam = create<JamStore>((set, getS) => ({
  jam: null, busy: false,
  start: async (pub) => {
    if (getS().busy) return;
    set({ busy: true });
    try { const v = await post<JamView>('/v1/jams', { public: pub }); set({ jam: v }); engineStart(v); }
    catch (e) { toast(errText(e), 'error'); }
    finally { set({ busy: false }); }
  },
  join: async (raw) => {
    const code = parseJamCode(raw);
    if (!code) { toast(t('jam.badCode'), 'error'); return false; }
    if (getS().busy) return false;
    if (getS().jam?.code === code) return true;
    set({ busy: true });
    try { const v = await post<JamView>(`/v1/jams/${code}/join`, {}); set({ jam: v }); engineStart(v); toast(t('jam.joined'), 'ok'); return true; }
    catch (e) { toast(errText(e), 'error'); return false; }
    finally { set({ busy: false }); }
  },
  leave: async () => {
    const j = getS().jam;
    engineStop();
    set({ jam: null });
    if (j) await post(`/v1/jams/${j.code}/leave`, {}).catch(() => {});
  },
}));

// ---------------------------------------------------------------- motor
let timer: ReturnType<typeof setInterval> | null = null;
let unsub: (() => void) | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let lastRev = -1;
let applying = false;
let offset = 0; // szerveridő - helyi idő (ms)
let code = '';
let isHost = false;

function engineStart(v: JamView) {
  engineStop();
  code = v.code; isHost = v.host; lastRev = -1;
  usePlayer.setState({ repeat: 'off' });
  if (isHost) {
    let sig = '';
    unsub = usePlayer.subscribe((s) => {
      const n = `${s.queue[s.index]?.id ?? 0}|${s.playing}|${s.queue.length}|${s.index}`;
      if (n !== sig) { sig = n; pushSoon(); }
    });
    pushSoon(0);
  } else void applyView(v);
  timer = setInterval(() => void tick(), 2000);
}
function engineStop() {
  if (timer) clearInterval(timer);
  if (pushTimer) clearTimeout(pushTimer);
  unsub?.();
  timer = null; pushTimer = null; unsub = null; code = ''; applying = false;
}

function ended(msg: string) {
  engineStop();
  useJam.setState({ jam: null });
  toast(msg, 'info');
}

async function tick() {
  const c = code;
  if (!c) return;
  try {
    const v = isHost ? await put<JamView>(`/v1/jams/${c}/state`, snapshot()) : await get<JamView>(`/v1/jams/${c}`);
    if (c !== code) return;
    offset = v.now - Date.now();
    useJam.setState({ jam: v });
    if (!isHost) await applyView(v);
  } catch (e) {
    if (e instanceof ApiError && (e.code === 'jam_ended' || e.code === 'not_member')) ended(t('jam.ended'));
    // hálózati hiba: a következő körben újra
  }
}

// ---- host: állapot feltöltése
function snapshot() {
  const p = usePlayer.getState(), cur = p.queue[p.index];
  const tid = cur ? cur.id : null;
  const queue = tid === null ? [] : p.queue.slice(p.index, p.index + 100).map((x) => x.id);
  return { tid, playing: p.playing && tid !== null, pos: p.position || 0, queue };
}
function pushSoon(ms = 250) {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { void tick(); }, ms);
}

// ---- tag: a host állapotának követése
const expected = (s: JamState) => s.pos + (s.playing ? Math.max(0, Date.now() + offset - s.at) / 1000 : 0);

async function applyView(v: JamView) {
  const s = v.state;
  if (!s || applying) return;
  const p = usePlayer.getState();
  if (v.rev !== lastRev) {
    applying = true;
    try {
      if (s.tid === null) { p.pause(); lastRev = v.rev; return; }
      const cur = p.queue[p.index];
      const want = expected(s);
      if (!cur || cur.id !== s.tid) {
        const ids = p.queue.map((x) => x.id);
        const at = ids.indexOf(s.tid);
        const same = at >= 0 && s.queue.every((id, k) => ids[at + k] === id);
        if (same) p.playAt(at, want);
        else {
          const list = await tracksFor(s.queue.length ? s.queue : [s.tid]);
          if (code !== v.code || !list.length) return;
          usePlayer.getState().playList(list, 0, 'Jam', false, want);
        }
      } else if (Math.abs(p.position - want) > 1.5) usePlayer.getState().seek(want);
      if (s.playing) usePlayer.getState().play(); else usePlayer.getState().pause();
      lastRev = v.rev;
    } catch { /* következő körben újra */ } finally { applying = false; }
    return;
  }
  // érdemi változás nélkül: csak a lassú elcsúszást javítjuk (ha a tag maga megállította, nem kényszerítjük)
  if (s.playing && p.playing && Math.abs(p.position - expected(s)) > 2.5) usePlayer.getState().seek(expected(s));
}
