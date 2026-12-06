// Lejátszó: sor, keverés, ismétlés; hang: expo-audio (háttérben és zárolt képernyőn is szól)
import { create } from 'zustand';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { abs, audioUrl } from '../lib/api';
import { artistNames, shuffle } from '../lib/format';
import type { Track } from '../types';

export type Repeat = 'off' | 'all' | 'one';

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
  current: () => Track | null;
  playList: (tracks: Track[], start?: number, ctx?: string, shuffleOn?: boolean) => void;
  playAt: (i: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  playNext: (t: Track) => void;
  addToQueue: (t: Track) => void;
  removeAt: (i: number) => void;
}

let player: AudioPlayer | null = null;
let orig: Track[] = [];           // az eredeti sorrend (a keverés kikapcsolásához)
let loadId = 0;
let finishedFor = -1;
let modeSet = false;

function ensurePlayer(): AudioPlayer {
  if (player) return player;
  if (!modeSet) {
    modeSet = true;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => {});
  }
  player = createAudioPlayer(null, { updateInterval: 250 });
  player.addListener('playbackStatusUpdate', (s: AudioStatus) => {
    const st = usePlayer.getState();
    const cur = st.current();
    const patch: Partial<PlayerState> = {
      playing: s.playing,
      buffering: s.isBuffering || (!s.isLoaded && !!cur),
      position: s.currentTime || 0,
      duration: s.duration > 0 ? s.duration : (cur?.duration_ms ?? 0) / 1000,
    };
    usePlayer.setState(patch);
    if (s.didJustFinish && finishedFor !== loadId) { finishedFor = loadId; handleEnd(); }
  });
  return player;
}

function handleEnd() {
  const st = usePlayer.getState();
  if (st.repeat === 'one') { void player?.seekTo(0); player?.play(); return; }
  if (st.index < st.queue.length - 1) st.playAt(st.index + 1);
  else if (st.repeat === 'all' && st.queue.length) st.playAt(0);
  else { player?.pause(); void player?.seekTo(0); usePlayer.setState({ playing: false, position: 0 }); }
}

function load(track: Track) {
  const p = ensurePlayer();
  loadId++;
  usePlayer.setState({ position: 0, duration: track.duration_ms / 1000, buffering: true });
  p.replace({ uri: audioUrl(track.audio_url) });
  p.play();
  try {
    p.setActiveForLockScreen(true, {
      title: track.title,
      artist: artistNames(track),
      albumTitle: track.album?.title,
      artworkUrl: abs(track.cover_url) || undefined,
    });
  } catch { /* a zárolt képernyős vezérlés nem kritikus */ }
}

export const usePlayer = create<PlayerState>((set, getS) => ({
  queue: [], index: -1, playing: false, buffering: false, position: 0, duration: 0, shuffle: false, repeat: 'off', ctx: '',
  current: () => getS().queue[getS().index] ?? null,
  playList: (tracks, start = 0, ctx = '', shuffleOn) => {
    if (!tracks.length) return;
    const sh = shuffleOn ?? getS().shuffle;
    orig = tracks;
    let queue = tracks, index = Math.min(Math.max(0, start), tracks.length - 1);
    if (sh) {
      const first = tracks[index];
      queue = [first, ...shuffle(tracks.filter((_, i) => i !== index))];
      index = 0;
    }
    set({ queue, index, ctx, shuffle: sh });
    load(queue[index]);
  },
  playAt: (i) => {
    const t = getS().queue[i];
    if (!t) return;
    set({ index: i });
    load(t);
  },
  toggle: () => {
    const p = ensurePlayer();
    if (!getS().current()) return;
    if (p.playing) p.pause(); else p.play();
  },
  next: () => {
    const st = getS();
    if (st.index < st.queue.length - 1) st.playAt(st.index + 1);
    else if (st.repeat === 'all' && st.queue.length) st.playAt(0);
  },
  prev: () => {
    const st = getS();
    if (st.position > 3 || st.index <= 0) { void ensurePlayer().seekTo(0); return; }
    st.playAt(st.index - 1);
  },
  seek: (sec) => { void ensurePlayer().seekTo(Math.max(0, sec)); set({ position: Math.max(0, sec) }); },
  toggleShuffle: () => {
    const st = getS(), cur = st.current();
    if (!cur) { set({ shuffle: !st.shuffle }); return; }
    if (!st.shuffle) {
      const rest = shuffle(st.queue.filter((_, i) => i !== st.index));
      set({ shuffle: true, queue: [cur, ...rest], index: 0 });
    } else {
      const base = orig.length ? orig : st.queue;
      const i = base.findIndex((t) => t.id === cur.id);
      set({ shuffle: false, queue: base, index: i >= 0 ? i : 0 });
    }
  },
  cycleRepeat: () => set({ repeat: getS().repeat === 'off' ? 'all' : getS().repeat === 'all' ? 'one' : 'off' }),
  playNext: (t) => {
    const st = getS();
    if (!st.queue.length) { st.playList([t], 0); return; }
    const q = [...st.queue];
    q.splice(st.index + 1, 0, t);
    set({ queue: q });
  },
  addToQueue: (t) => {
    const st = getS();
    if (!st.queue.length) { st.playList([t], 0); return; }
    set({ queue: [...st.queue, t] });
  },
  removeAt: (i) => {
    const st = getS();
    if (i === st.index || i < 0 || i >= st.queue.length) return;
    const q = st.queue.filter((_, k) => k !== i);
    set({ queue: q, index: i < st.index ? st.index - 1 : st.index });
  },
}));
