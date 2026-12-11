// Helyi beállítások (téma, kiemelőszín, alvás-időzítő nélkül): AsyncStorage-ban
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'luno.settings.v1';

interface State {
  ready: boolean;
  theme: ThemeMode;
  accent: string;
  haptics: boolean;
  opus: boolean;
  normalize: boolean;
  load: () => Promise<void>;
  setTheme: (t: ThemeMode) => void;
  setAccent: (a: string) => void;
  setHaptics: (v: boolean) => void;
  setOpus: (v: boolean) => void;
  setNormalize: (v: boolean) => void;
}

const persist = () => {
  const { theme, accent, haptics, opus, normalize } = useSettings.getState();
  void AsyncStorage.setItem(KEY, JSON.stringify({ theme, accent, haptics, opus, normalize })).catch(() => {});
};

export const useSettings = create<State>((set) => ({
  ready: false, theme: 'system', accent: 'luno', haptics: true, opus: true, normalize: true,
  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw) as Partial<State>;
        set({
          theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : 'system',
          accent: typeof v.accent === 'string' ? v.accent : 'luno',
          haptics: v.haptics !== false,
          opus: v.opus !== false,
          normalize: v.normalize !== false,
        });
      }
    } catch { /* alapértelmezett */ }
    set({ ready: true });
  },
  setTheme: (theme) => { set({ theme }); persist(); },
  setAccent: (accent) => { set({ accent }); persist(); },
  setHaptics: (haptics) => { set({ haptics }); persist(); },
  setOpus: (opus) => { set({ opus }); persist(); },
  setNormalize: (normalize) => { set({ normalize }); persist(); },
}));
