// Hangerő-kiegyenlítés (ReplayGain-szerű): a szerver minden számhoz megméri az integrált hangosságot (LUFS, EBU R128).
// A lejátszó a számot a célszintre halkítja, így egy hangos master után sem kell lehalkítani / felhangosítani kézzel.
// Csak halkítunk (a lejátszó hangereje 0..1): a célszintnél halkabb számot nem erősítjük, ezért nem is torzíthat.
export const TARGET_LUFS = -14;       // ugyanaz a szint, mint a legtöbb streaming szolgáltatónál
export const MIN_GAIN_DB = -18;       // egy téves mérés se tegyen szinte hallhatatlanná egy számot

import type { Track } from '../types';

/** Lineáris erősítés (0..1) egy számhoz; 1, ha nincs mérés vagy ki van kapcsolva. */
export function gainFor(track: Track | null | undefined, enabled: boolean): number {
  if (!enabled || !track || typeof track.loudness !== 'number' || !Number.isFinite(track.loudness)) return 1;
  const db = Math.max(MIN_GAIN_DB, Math.min(0, TARGET_LUFS - track.loudness));
  return Math.pow(10, db / 20);
}
