// A natív Ogg Opus modul JS-oldala. Ha a modul nincs a buildben (pl. Expo Go, vagy a fordítás kihagyta), `native` null.
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface LunoOpusStatus { playing: boolean; buffering: boolean; position: number; duration: number }
export interface LunoOpusNative {
  isSupported(): boolean;
  load(url: string, startAt: number, autoplay: boolean, duration: number, meta: Record<string, unknown>): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setGain(gain: number): void;
  stop(): void;
  /** Gyorsítótár be/ki + méretkorlát (MB, 0 = korlátlan). */
  setCache(enabled: boolean, limitMB: number): void;
  cacheStats(): { bytes: number; ids: number[] };
  clearCache(): void;
  addListener(event: 'status', cb: (s: LunoOpusStatus) => void): { remove(): void };
  addListener(event: 'ended', cb: () => void): { remove(): void };
  addListener(event: 'error', cb: (e: { message: string }) => void): { remove(): void };
  addListener(event: 'remote', cb: (e: { cmd: 'next' | 'prev' }) => void): { remove(): void };
}

export const native: LunoOpusNative | null = requireOptionalNativeModule<LunoOpusNative>('LunoOpus');
