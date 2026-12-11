// Felületi állapot: értesítések (toast), megerősítő / beviteli párbeszédablak, hálózati állapot
import { Alert } from 'react-native';
import { create } from 'zustand';
import * as Haptics from 'expo-haptics';
import { t } from '../lib/i18n';
import { useSettings } from './settings';

export type ToastKind = 'ok' | 'error' | 'info';
export interface ToastItem { id: number; text: string; kind: ToastKind }
export interface DialogReq {
  title: string; text?: string; ok: string; cancel?: string; danger?: boolean;
  input?: { value: string; placeholder?: string; max?: number; url?: boolean };
  resolve: (v: string | boolean | null) => void;
}

interface UIState {
  toasts: ToastItem[];
  dialog: DialogReq | null;
  offline: boolean;
}
export const useUI = create<UIState>(() => ({ toasts: [], dialog: null, offline: false }));

let seq = 0;
export function toast(text: string, kind: ToastKind = 'info') {
  const id = ++seq;
  useUI.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
  if (kind === 'error') haptic('error');
  setTimeout(() => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 4200 : 2600);
}

// Megerősítés: true / false
export const confirmDialog = (o: { title: string; text?: string; ok: string; cancel?: string; danger?: boolean }) =>
  new Promise<boolean>((resolve) => useUI.setState({ dialog: { ...o, resolve: (v) => resolve(v === true) } }));

// Natív (iOS) megerősítő ablak: alsó lapokból (Modal) is megjelenik, a saját párbeszédablak ott a lap mögé kerülne
export const confirmNative = (o: { title: string; text?: string; ok: string; cancel?: string; danger?: boolean }) =>
  new Promise<boolean>((resolve) => Alert.alert(o.title, o.text, [
    { text: o.cancel ?? t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
    { text: o.ok, style: o.danger ? 'destructive' : 'default', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));

// Szövegbevitel: a beírt szöveg, vagy null (mégse)
export const promptDialog = (o: { title: string; text?: string; ok: string; cancel?: string; value?: string; placeholder?: string; max?: number; url?: boolean }) =>
  new Promise<string | null>((resolve) => useUI.setState({
    dialog: { title: o.title, text: o.text, ok: o.ok, cancel: o.cancel, input: { value: o.value ?? '', placeholder: o.placeholder, max: o.max, url: o.url }, resolve: (v) => resolve(typeof v === 'string' ? v : null) },
  }));

export function setOffline(v: boolean) { if (useUI.getState().offline !== v) useUI.setState({ offline: v }); }

// Haptikus visszajelzés (a Beállításokban kikapcsolható)
export function haptic(kind: 'tap' | 'select' | 'ok' | 'error' = 'tap') {
  if (!useSettings.getState().haptics) return;
  try {
    if (kind === 'select') void Haptics.selectionAsync();
    else if (kind === 'ok') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'error') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch { /* nem kritikus */ }
}
