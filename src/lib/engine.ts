// Hang-motor: egységes felület a lejátszó (store/player.ts) és a tényleges dekódoló közé.
//  • ExpoAudioEngine – expo-audio (AAC/m4a: a szerver az Opus fájlból készíti, mert az iOS nem tud Ogg Opust)
//  • OpusEngine      – natív Expo modul (modules/luno-opus): Ogg Opus közvetlen dekódolása, AVAudioEngine-nel (lásd opusEngine.ts)
// Ha a natív modul nincs meg, vagy hibázik, a lejátszó automatikusan az AAC-s motorra vált.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { native } from '../../modules/luno-opus';
import { abs, audioUrl } from './api';
import { useSettings } from '../store/settings';
import { artistNames } from './format';
import type { Track } from '../types';

export interface EngineStatus { playing: boolean; buffering: boolean; position: number; duration: number }
export interface EngineHandlers {
  status: (s: EngineStatus) => void;
  ended: () => void;
  error: (message: string) => void;
  remote?: (cmd: 'next' | 'prev') => void;
}
export interface Engine {
  readonly name: string;
  setHandlers(h: EngineHandlers): void;
  load(track: Track, startAt: number, autoplay: boolean): void;
  play(): void;
  pause(): void;
  seek(sec: number): void;
  stop(): void;
  hasSource(): boolean;
  /** Hangerő-kiegyenlítés: lineáris erősítés 0..1 (a következő betöltésre is érvényes) */
  setGain(gain: number): void;
}

let modeSet = false;
const setMode = () => {
  if (modeSet) return;
  modeSet = true;
  void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => {});
};

export class ExpoAudioEngine implements Engine {
  readonly name = 'aac';
  private player: AudioPlayer | null = null;
  private h: EngineHandlers | null = null;
  private loadId = 0;
  private finishedFor = -1;
  private source = false;
  private pendingSeek = 0;
  private gain = 1;

  setHandlers(h: EngineHandlers) { this.h = h; }
  hasSource() { return this.source; }

  private ensure(): AudioPlayer {
    if (this.player) return this.player;
    setMode();
    const p = createAudioPlayer(null, { updateInterval: 250 });
    p.volume = this.gain;
    p.addListener('playbackStatusUpdate', (s: AudioStatus) => {
      if (this.pendingSeek > 0 && s.isLoaded && s.duration > 0) { const at = this.pendingSeek; this.pendingSeek = 0; void p.seekTo(at); }
      this.h?.status({ playing: s.playing, buffering: s.isBuffering || !s.isLoaded, position: s.currentTime || 0, duration: s.duration > 0 ? s.duration : 0 });
      if (s.didJustFinish && this.finishedFor !== this.loadId) { this.finishedFor = this.loadId; this.h?.ended(); }
    });
    this.player = p;
    return p;
  }

  load(track: Track, startAt: number, autoplay: boolean) {
    const p = this.ensure();
    this.loadId++;
    this.source = true;
    this.pendingSeek = startAt > 1 ? startAt : 0;
    p.replace({ uri: audioUrl(track.audio_url) });
    if (autoplay) p.play();
    try {
      p.setActiveForLockScreen(true, { title: track.title, artist: artistNames(track), albumTitle: track.album?.title, artworkUrl: abs(track.cover_url) || undefined });
    } catch { /* a zárolt képernyős vezérlés nem kritikus */ }
  }
  setGain(gain: number) { this.gain = gain; if (this.player) this.player.volume = gain; }
  play() { this.ensure().play(); }
  pause() { this.ensure().pause(); }
  seek(sec: number) { void this.ensure().seekTo(Math.max(0, sec)); }
  stop() {
    try { this.player?.pause(); void this.player?.seekTo(0); this.player?.clearLockScreenControls(); } catch { /* */ }
    this.source = false;
  }
}


// ---------------------------------------------------------------- natív Ogg Opus motor (modules/luno-opus)
export class OpusEngine implements Engine {
  readonly name = 'opus';
  private h: EngineHandlers | null = null;
  private source = false;
  private wired = false;

  static supported(): boolean {
    try { return !!native && native.isSupported(); } catch { return false; }
  }

  setHandlers(h: EngineHandlers) {
    this.h = h;
    if (this.wired || !native) return;
    this.wired = true;
    native.addListener('status', (s) => this.h?.status({ playing: s.playing, buffering: s.buffering, position: s.position, duration: s.duration }));
    native.addListener('ended', () => this.h?.ended());
    native.addListener('error', (e) => this.h?.error(e.message));
    native.addListener('remote', (e) => this.h?.remote?.(e.cmd));
  }
  hasSource() { return this.source; }
  load(track: Track, startAt: number, autoplay: boolean) {
    if (!native) { this.h?.error('natív modul nincs'); return; }
    this.source = true;
    native.load(abs(track.audio_url)!, startAt, autoplay, track.duration_ms / 1000, {
      title: track.title, artist: artistNames(track), album: track.album?.title ?? '', artwork: abs(track.cover_url) ?? '',
    });
  }
  setGain(gain: number) { try { native?.setGain(gain); } catch { /* */ } }
  play() { native?.play(); }
  pause() { native?.pause(); }
  seek(sec: number) { native?.seek(Math.max(0, sec)); }
  stop() { try { native?.stop(); } catch { /* */ } this.source = false; }
}

// ---------------------------------------------------------------- okos motor: Opus, ha elérhető és megbízható; különben AAC
// Ha az Opus motor rendszerszintű hibát jelez (dekóder / hangmotor), az adott szám az AAC motoron azonnal újraindul a megszakadt
// pozícióról, és az app futása hátralévő részére (és ugyanennek a verziónak a következő indításaira) az AAC marad.
// Hálózati hibánál (letöltés / HTTP) nem váltunk: az nem az Opus hibája.
const OFF_KEY = `luno.opus.off.${Constants.expoConfig?.version ?? '0'}`;
class SmartEngine implements Engine {
  private aac = new ExpoAudioEngine();
  private opus: OpusEngine | null = OpusEngine.supported() ? new OpusEngine() : null;
  private active: Engine = this.aac;
  private h: EngineHandlers | null = null;
  private last: { track: Track; autoplay: boolean } | null = null;
  private pos = 0;
  private disabled = false;

  constructor() {
    void AsyncStorage.getItem(OFF_KEY).then((v) => { if (v === '1') this.disabled = true; }).catch(() => {});
  }
  get name() { return this.active.name; }
  hasSource() { return this.active.hasSource(); }

  setHandlers(h: EngineHandlers) {
    this.h = h;
    const wrap = (e: Engine): EngineHandlers => ({
      status: (s: EngineStatus) => { if (this.active === e) { this.pos = s.position; h.status(s); } },
      ended: () => { if (this.active === e) h.ended(); },
      remote: h.remote,
      error: (m: string) => { if (this.active === e) this.onError(e, m); },
    });
    this.aac.setHandlers(wrap(this.aac));
    this.opus?.setHandlers(wrap(this.opus));
  }

  private onError(e: Engine, message: string) {
    if (e === this.opus && this.last && !/^(HTTP|letöltés)/.test(message)) {
      // rendszerszintű Opus-hiba: AAC-re váltunk, és onnan folytatjuk
      this.disabled = true;
      void AsyncStorage.setItem(OFF_KEY, '1').catch(() => {});
      const { track, autoplay } = this.last;
      const at = this.pos;
      this.opus?.stop();
      this.active = this.aac;
      this.aac.load(track, at, autoplay);
      return;
    }
    this.h?.error(message);
  }

  load(track: Track, startAt: number, autoplay: boolean) {
    this.last = { track, autoplay };
    const useOpus = !!this.opus && !this.disabled && useSettings.getState().opus;
    const next: Engine = useOpus ? this.opus! : this.aac;
    if (this.active !== next) { this.active.stop(); this.active = next; }
    this.pos = startAt;
    next.load(track, startAt, autoplay);
  }
  private gain = 1;
  setGain(gain: number) { this.gain = gain; this.aac.setGain(gain); this.opus?.setGain(gain); }
  play() { this.active.play(); }
  pause() { this.active.pause(); }
  seek(sec: number) { this.pos = sec; this.active.seek(sec); }
  stop() { this.active.stop(); }
}

export function createEngine(): Engine {
  return new SmartEngine();
}
