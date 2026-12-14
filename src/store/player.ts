// Lejátszó: sor, keverés, ismétlés, alvás-időzítő, folytatás az utolsó számról. A tényleges hang a lib/engine.ts motoré.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createEngine, type Engine, type EngineStatus } from '../lib/engine';
import { shuffle } from '../lib/format';
import { gainFor } from '../lib/loudness';
import { useSettings } from './settings';
import { useOffline } from './offline';
import { t } from '../lib/i18n';
import { toast } from './ui';
import type { Track } from '../types';

export type Repeat = 'off' | 'all' | 'one';
export type Sleep = { mode: 'off' } | { mode: 'timer'; endsAt: number } | { mode: 'track' };

interface PlayerState {
  queue: Track[];
  index: number;
  playing: boolean;
  buffering: boolean;
  position: number; // mp
  duration: number; // mp
  shuffle: boolean;
  repeat: Repeat;
  ctx: string; // honnan szól (cím), a lejátszó fejlécéhez
  sleep: Sleep;
  engineName: string;
  current: () => Track | null;
  playList: (tracks: Track[], start?: number, ctx?: string, shuffleOn?: boolean, startAt?: number) => void;
  playAt: (i: number, startAt?: number) => void;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  playNext: (t: Track) => void;
  addToQueue: (t: Track) => void;
  removeAt: (i: number) => void;
  clearUpcoming: () => void;
  setSleep: (minutes: number | 'track' | null) => void;
  restore: () => Promise<void>;
}

const KEY = 'luno.player.v1';
let engine: Engine | null = null;
let orig: Track[] = [];           // az eredeti sorrend (a keverés kikapcsolásához)
let sourceLoaded = false;         // van-e betöltött hang a motorban (visszaállítás után még nincs)
let resumeAt = 0;                 // visszaállított pozíció: az első lejátszáskor ide ugrunk
let errStreak = 0;
let watchdog: ReturnType<typeof setTimeout> | null = null;
let sleepTimer: ReturnType<typeof setInterval> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastSavedPos = 0;

function eng(): Engine {
  if (engine) return engine;
  engine = createEngine();
  engine.setHandlers({
    status: onStatus,
    ended: handleEnd,
    error: onError,
    remote: (cmd) => { if (cmd === 'next') usePlayer.getState().next(); else usePlayer.getState().prev(); },
  });
  usePlayer.setState({ engineName: engine.name });
  return engine;
}

function onStatus(s: EngineStatus) {
  const cur = usePlayer.getState().current();
  if (s.playing || s.position > 0) { clearWatchdog(); if (s.playing) errStreak = 0; }
  usePlayer.setState({
    engineName: engine?.name ?? '',
    playing: s.playing,
    buffering: s.buffering && !!cur,
    position: s.position,
    duration: s.duration > 0 ? s.duration : (cur?.duration_ms ?? 0) / 1000,
  });
  if (Math.abs(s.position - lastSavedPos) > 15) { lastSavedPos = s.position; saveSoon(); }
}

function clearWatchdog() { if (watchdog) { clearTimeout(watchdog); watchdog = null; } }
function armWatchdog() {
  clearWatchdog();
  // ha 30 mp alatt sem indul el a szám, hibának vesszük (a motor nem mindig jelez hibát)
  watchdog = setTimeout(() => { if (!usePlayer.getState().playing) onError('timeout'); }, 30_000);
}

function onError(_msg: string) {
  clearWatchdog();
  const st = usePlayer.getState();
  errStreak++;
  if (errStreak >= Math.min(3, Math.max(1, st.queue.length))) {
    errStreak = 0;
    toast(t('player.openingError'), 'error');
    usePlayer.setState({ playing: false, buffering: false });
    return;
  }
  toast(`${t('player.openingError')} ${t('player.skip')}`, 'error');
  setTimeout(() => usePlayer.getState().next(), 700);
}

function handleEnd() {
  const st = usePlayer.getState();
  if (st.sleep.mode === 'track') {
    usePlayer.setState({ sleep: { mode: 'off' } });
    eng().pause();
    eng().seek(0);
    usePlayer.setState({ playing: false, position: 0 });
    toast(t('sleep.stopped'), 'info');
    return;
  }
  if (st.repeat === 'one') { eng().seek(0); eng().play(); return; }
  if (st.index < st.queue.length - 1) st.playAt(st.index + 1);
  else if (st.repeat === 'all' && st.queue.length) st.playAt(0);
  else { eng().pause(); eng().seek(0); usePlayer.setState({ playing: false, position: 0 }); }
}

function load(track: Track, startAt = 0, autoplay = true) {
  const e = eng();
  sourceLoaded = true;
  resumeAt = 0;
  lastSavedPos = startAt;
  usePlayer.setState({ position: startAt, duration: track.duration_ms / 1000, buffering: true });
  e.setGain(gainFor(track, useSettings.getState().normalize));
  e.load(track, startAt, autoplay);
  useOffline.getState().note(track);
  setTimeout(() => useOffline.getState().refresh(), 4000);   // a fájl a letöltés végén kerül a lemezre
  if (autoplay) armWatchdog();
  saveSoon();
}

// ---- az utolsó állapot mentése / visszaállítása (az app újraindítása után is folytatható)
function saveSoon() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const st = usePlayer.getState();
    if (!st.queue.length) { void AsyncStorage.removeItem(KEY).catch(() => {}); return; }
    // legfeljebb 150 szám a jelenlegi körül
    const from = Math.max(0, st.index - 20), to = Math.min(st.queue.length, from + 150);
    const payload = { queue: st.queue.slice(from, to), index: st.index - from, position: st.position, shuffle: st.shuffle, repeat: st.repeat, ctx: st.ctx };
    void AsyncStorage.setItem(KEY, JSON.stringify(payload)).catch(() => {});
  }, 1500);
}

// a kapcsoló átváltásakor a most szóló számra is azonnal érvényes
useSettings.subscribe((s, prev) => {
  if (s.normalize !== prev.normalize && engine) engine.setGain(gainFor(usePlayer.getState().current(), s.normalize));
});

export const usePlayer = create<PlayerState>((set, getS) => ({
  queue: [], index: -1, playing: false, buffering: false, position: 0, duration: 0, shuffle: false, repeat: 'off', ctx: '', sleep: { mode: 'off' }, engineName: '',
  current: () => getS().queue[getS().index] ?? null,

  playList: (tracks, start = 0, ctx = '', shuffleOn, startAt = 0) => {
    if (!tracks.length) return;
    const sh = shuffleOn ?? getS().shuffle;
    orig = tracks;
    let queue = tracks, index = Math.min(Math.max(0, start), tracks.length - 1);
    if (sh) {
      const first = tracks[index];
      queue = [first, ...shuffle(tracks.filter((_, i) => i !== index))];
      index = 0;
    }
    errStreak = 0;
    set({ queue, index, ctx, shuffle: sh });
    load(queue[index], startAt);
  },
  playAt: (i, startAt = 0) => {
    const tr = getS().queue[i];
    if (!tr) return;
    set({ index: i });
    load(tr, startAt);
  },
  toggle: () => {
    const st = getS();
    const cur = st.current();
    if (!cur) return;
    if (!sourceLoaded) { load(cur, resumeAt, true); return; }   // visszaállított állapotból az első lejátszás
    if (st.playing) eng().pause(); else eng().play();
  },
  play: () => {
    const cur = getS().current();
    if (!cur) return;
    if (!sourceLoaded) load(cur, resumeAt, true); else eng().play();
  },
  pause: () => { if (sourceLoaded) eng().pause(); },
  next: () => {
    const st = getS();
    if (st.index < st.queue.length - 1) st.playAt(st.index + 1);
    else if (st.repeat === 'all' && st.queue.length) st.playAt(0);
  },
  prev: () => {
    const st = getS();
    if (st.position > 3 || st.index <= 0) { eng().seek(0); set({ position: 0 }); return; }
    st.playAt(st.index - 1);
  },
  seek: (sec) => {
    const v = Math.max(0, sec);
    if (!sourceLoaded) { resumeAt = v; set({ position: v }); return; }
    eng().seek(v);
    set({ position: v });
  },
  toggleShuffle: () => {
    const st = getS(), cur = st.current();
    if (!cur) { set({ shuffle: !st.shuffle }); saveSoon(); return; }
    if (!st.shuffle) {
      const rest = shuffle(st.queue.filter((_, i) => i !== st.index));
      if (!orig.length) orig = st.queue;
      set({ shuffle: true, queue: [cur, ...rest], index: 0 });
    } else {
      const base = orig.length ? orig : st.queue;
      const i = base.findIndex((x) => x.id === cur.id);
      set({ shuffle: false, queue: base, index: i >= 0 ? i : 0 });
    }
    saveSoon();
  },
  cycleRepeat: () => { set({ repeat: getS().repeat === 'off' ? 'all' : getS().repeat === 'all' ? 'one' : 'off' }); saveSoon(); },
  playNext: (tr) => {
    const st = getS();
    if (!st.queue.length) { st.playList([tr], 0); return; }
    const q = [...st.queue];
    q.splice(st.index + 1, 0, tr);
    set({ queue: q });
    saveSoon();
  },
  addToQueue: (tr) => {
    const st = getS();
    if (!st.queue.length) { st.playList([tr], 0); return; }
    set({ queue: [...st.queue, tr] });
    saveSoon();
  },
  removeAt: (i) => {
    const st = getS();
    if (i === st.index || i < 0 || i >= st.queue.length) return;
    const q = st.queue.filter((_, k) => k !== i);
    set({ queue: q, index: i < st.index ? st.index - 1 : st.index });
    saveSoon();
  },
  clearUpcoming: () => {
    const st = getS();
    if (st.index < 0) return;
    set({ queue: st.queue.slice(0, st.index + 1) });
    saveSoon();
  },
  setSleep: (m) => {
    if (sleepTimer) { clearInterval(sleepTimer); sleepTimer = null; }
    if (m === null) { set({ sleep: { mode: 'off' } }); toast(t('sleep.cleared'), 'info'); return; }
    if (m === 'track') { set({ sleep: { mode: 'track' } }); toast(t('sleep.setEnd'), 'ok'); return; }
    set({ sleep: { mode: 'timer', endsAt: Date.now() + m * 60_000 } });
    toast(t('sleep.set', { n: m }), 'ok');
    sleepTimer = setInterval(() => {
      const s = getS().sleep;
      if (s.mode !== 'timer') { if (sleepTimer) clearInterval(sleepTimer); sleepTimer = null; return; }
      if (Date.now() >= s.endsAt) {
        if (sleepTimer) clearInterval(sleepTimer);
        sleepTimer = null;
        set({ sleep: { mode: 'off' } });
        if (sourceLoaded) eng().pause();
        toast(t('sleep.stopped'), 'info');
      }
    }, 5000);
  },
  restore: async () => {
    if (getS().queue.length) return;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (!raw) return;
      const v = JSON.parse(raw) as { queue: Track[]; index: number; position: number; shuffle: boolean; repeat: Repeat; ctx: string };
      if (!Array.isArray(v.queue) || !v.queue.length || v.index < 0 || v.index >= v.queue.length) return;
      orig = v.queue;
      resumeAt = Math.max(0, v.position || 0);
      sourceLoaded = false;
      set({ queue: v.queue, index: v.index, position: resumeAt, duration: (v.queue[v.index].duration_ms || 0) / 1000, shuffle: !!v.shuffle, repeat: v.repeat || 'off', ctx: v.ctx || '' });
    } catch { /* nincs mit visszaállítani */ }
  },
}));
