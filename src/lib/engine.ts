// Hang-motor: egységes felület a lejátszó (store/player.ts) és a tényleges dekódoló közé.
// Az app kizárólag natív Ogg Opus lejátszást használ (modules/luno-opus): a szerver eredeti Opus fájlját
// az Apple Opus dekóderével bontja ki és AVAudioEngine-nel játssza (nincs AAC-átalakítás, pontosabb hang).
import { native } from '../../modules/luno-opus';
import { abs } from './api';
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
    if (!native || !OpusEngine.supported()) { this.h?.error('az Opus lejátszó nem érhető el ezen az eszközön'); return; }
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

export function createEngine(): Engine {
  return new OpusEngine();
}
