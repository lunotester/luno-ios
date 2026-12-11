// A Luno arculat (az asztali app tokenjei alapján): fekete alap, finom szürkék, fehér kiemelés.
// Sötét és világos téma + kiemelőszín (ugyanazok, mint az asztali appban), a beállítás a Beállítások → Megjelenés oldalon.
import { useMemo } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useSettings } from './store/settings';

const DARK = {
  bg: '#000000', panel: '#0d0d0d', card: '#171717', card2: '#1f1f1f', card3: '#262626',
  line: '#232323', line2: '#2e2e2e', text: '#ffffff', muted: '#8f8f8f', faint: '#4f4f4f',
  ok: '#7be3a1', warn: '#ffcf6b', bad: '#ff6b6b',
  hover: 'rgba(255,255,255,0.06)', press: 'rgba(255,255,255,0.1)', scrim: 'rgba(0,0,0,0.6)',
};
const LIGHT: typeof DARK = {
  bg: '#f7f7f8', panel: '#f0f0f2', card: '#ffffff', card2: '#f0f0f2', card3: '#e6e6e9',
  line: '#e2e2e5', line2: '#d6d6da', text: '#0a0a0a', muted: '#6b6b70', faint: '#b2b2b8',
  ok: '#148f4d', warn: '#a56a00', bad: '#d23434',
  hover: 'rgba(0,0,0,0.05)', press: 'rgba(0,0,0,0.09)', scrim: 'rgba(0,0,0,0.4)',
};

// kiemelőszínek: a "luno" az arculat fekete-fehér alapja (világos témában fekete)
export const ACCENTS: { id: string; color: string; ink: string }[] = [
  { id: 'luno', color: '#f4f4f4', ink: '#000000' },
  { id: 'lime', color: '#d4f2c2', ink: '#0b1a05' },
  { id: 'yellow', color: '#f3ef6a', ink: '#1a1800' },
  { id: 'green', color: '#9ef06a', ink: '#0b1a05' },
  { id: 'blue', color: '#5b8cff', ink: '#ffffff' },
  { id: 'pink', color: '#f7c6ee', ink: '#2a0a24' },
  { id: 'mint', color: '#c4f5e6', ink: '#042118' },
  { id: 'red', color: '#ff5c5c', ink: '#ffffff' },
  { id: 'violet', color: '#9d7bff', ink: '#ffffff' },
];

export type Colors = typeof DARK & { accent: string; accentInk: string; dark: boolean };
export const R = { sm: 9, md: 12, lg: 16, pill: 999 };

export function makeColors(dark: boolean, accentId: string): Colors {
  const a = ACCENTS.find((x) => x.id === accentId) ?? ACCENTS[0];
  const luno = a.id === 'luno' && !dark;
  return { ...(dark ? DARK : LIGHT), dark, accent: luno ? '#0a0a0a' : a.color, accentInk: luno ? '#ffffff' : a.ink };
}

export function useIsDark() {
  const theme = useSettings((s) => s.theme);
  const system = useColorScheme();
  return theme === 'dark' || (theme === 'system' && system !== 'light');
}

export function useColors(): Colors {
  const dark = useIsDark();
  const accent = useSettings((s) => s.accent);
  return useMemo(() => makeColors(dark, accent), [dark, accent]);
}

// Témafüggő stílusok: a `make` modulszintű (állandó) függvény legyen
export function useStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(make: (C: Colors) => T): T {
  const C = useColors();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(make(C)), [C]);
}
