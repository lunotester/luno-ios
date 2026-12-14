// Helyi beállítások (téma, kiemelőszín, nyelv, alvás-időzítő nélkül): AsyncStorage-ban
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setLang, type Lang } from '../lib/i18n';
import { navRef } from '../navRef';
import { applyCacheConfig } from '../lib/engine';

export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'luno.settings.v1';

interface State {
  ready: boolean;
  theme: ThemeMode;
  accent: string;
  haptics: boolean;
  normalize: boolean;
  cacheEnabled: boolean;   // offline gyorsítótár (meghallgatott számok mentése a telefonra)
  cacheLimitGB: number;    // 0 = korlátlan
  language: Lang;
  load: () => Promise<void>;
  setTheme: (t: ThemeMode) => void;
  setAccent: (a: string) => void;
  setHaptics: (v: boolean) => void;
  setNormalize: (v: boolean) => void;
  setCacheEnabled: (v: boolean) => void;
  setCacheLimit: (gb: number) => void;
  setLanguage: (l: Lang) => void;
}

// nyelvváltáskor a navigáció újraépül (minden szöveg újrarajzolódik); ezzel az állapottal ugyanott folytatódik
export let navRestore: unknown = undefined;

const persist = () => {
  const { theme, accent, haptics, normalize, cacheEnabled, cacheLimitGB, language } = useSettings.getState();
  void AsyncStorage.setItem(KEY, JSON.stringify({ theme, accent, haptics, normalize, cacheEnabled, cacheLimitGB, language })).catch(() => {});
};

export const useSettings = create<State>((set) => ({
  ready: false, theme: 'system', accent: 'luno', haptics: true, normalize: true, cacheEnabled: true, cacheLimitGB: 5, language: 'en',
  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw) as Partial<State>;
        set({
          theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : 'system',
          accent: typeof v.accent === 'string' ? v.accent : 'luno',
          haptics: v.haptics !== false,
          normalize: v.normalize !== false,
          cacheEnabled: v.cacheEnabled !== false,
          cacheLimitGB: typeof v.cacheLimitGB === 'number' && v.cacheLimitGB >= 0 && v.cacheLimitGB <= 100 ? v.cacheLimitGB : 5,
          language: v.language === 'hu' ? 'hu' : 'en',
        });
      }
    } catch { /* alapértelmezett */ }
    setLang(useSettings.getState().language);
    applyCacheConfig(useSettings.getState().cacheEnabled, useSettings.getState().cacheLimitGB);
    set({ ready: true });
  },
  setTheme: (theme) => { set({ theme }); persist(); },
  setAccent: (accent) => { set({ accent }); persist(); },
  setHaptics: (haptics) => { set({ haptics }); persist(); },
  setNormalize: (normalize) => { set({ normalize }); persist(); },
  setCacheEnabled: (cacheEnabled) => { set({ cacheEnabled }); persist(); applyCacheConfig(cacheEnabled, useSettings.getState().cacheLimitGB); },
  setCacheLimit: (cacheLimitGB) => { set({ cacheLimitGB }); persist(); applyCacheConfig(useSettings.getState().cacheEnabled, cacheLimitGB); },
  setLanguage: (language) => {
    if (language === useSettings.getState().language) return;
    navRestore = navRef.isReady() ? navRef.getRootState() : undefined;
    setLang(language); set({ language }); persist();
  },
}));
