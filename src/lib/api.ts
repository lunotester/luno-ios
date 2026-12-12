// Luno szerver API kliens. A munkamenet-token (Bearer) a Keychainben él (expo-secure-store).
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { setOffline } from '../store/ui';

const TOKEN_KEY = 'luno.token';
const LEGACY_SERVER_KEY = 'luno.server';   // régi verziók: a felhasználó által megadott szervercím (már nem használjuk)

// Az app kizárólag a Luno backenddel beszél, mindig HTTPS-en. A cím nem állítható: így a bejelentkezési token
// sosem kerülhet idegen (vagy titkosítatlan) szerverre.
const SERVER = 'https://tryluno.hu';

// Beszédes User-Agent, hogy a szerver (biztonsági napló, e-mailek, "Bejelentkezett eszközök") felismerje az eszközt:
//   "Luno/1.0.0 (iOS 18.2; iPhone15,3; iPhone 14 Pro Max) LunoMobile/1"
// Alapból a React Native csak "Luno/1 CFNetwork/… Darwin/…" UA-t küldene (buildszám + kernelverzió).
const uaPart = (v: unknown) => String(v ?? '').replace(/[^ -~]/g, '').replace(/[;()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const USER_AGENT = (() => {
  try {
    const ver = uaPart(Constants.expoConfig?.version) || '0';
    const build = uaPart(Constants.expoConfig?.ios?.buildNumber).replace(/\D/g, '') || '0';
    const os = uaPart(Device.osVersion ?? Platform.Version) || '0';
    const id = uaPart(Device.modelId) || (Device.isDevice ? 'iPhone' : 'Simulator');
    const name = uaPart(Device.modelName);
    return `Luno/${ver} (iOS ${os}; ${id}${name && name !== id ? `; ${name}` : ''}) LunoMobile/${build}`;
  } catch {
    return 'Luno/0 (iOS 0; iPhone) LunoMobile/0';
  }
})();
export const userAgent = () => USER_AGENT;

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export async function initApi() {
  try { token = await SecureStore.getItemAsync(TOKEN_KEY); } catch { token = null; }
  // régi verzió egyéni szerverrel: annak a tokenje nem a Luno szerveré, ezért eldobjuk (újra be kell jelentkezni)
  try {
    const legacy = await AsyncStorage.getItem(LEGACY_SERVER_KEY);
    if (legacy !== null) {
      if (legacy.replace(/\/+$/, '') !== SERVER) await setToken(null);
      await AsyncStorage.removeItem(LEGACY_SERVER_KEY);
    }
  } catch { /* */ }
}
export const serverUrl = () => SERVER;
export const hasToken = () => !!token;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
async function setToken(t: string | null) {
  token = t;
  try { if (t) await SecureStore.setItemAsync(TOKEN_KEY, t); else await SecureStore.deleteItemAsync(TOKEN_KEY); } catch { /* */ }
}

export class ApiError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown> | null;
  constructor(status: number, code: string, body?: Record<string, unknown> | null) {
    super(code);
    this.status = status;
    this.code = code;
    this.body = body ?? null;
  }
  get offline() { return this.status === 0; }
}

// abszolút URL a szerver relatív útvonalaiból (hang, borító). Abszolút címet csak HTTPS-en fogadunk el.
export const abs = (p: string | null | undefined) => {
  if (!p) return null;
  if (p.startsWith('/') && !p.startsWith('//')) return SERVER + p;
  return /^https:\/\/[^\s]+$/i.test(p) ? p : null;
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  // csak a Luno szerver saját útvonalai (a token máshová nem mehet)
  if (!path.startsWith('/') || path.startsWith('//')) throw new ApiError(400, 'bad_path');
  const headers: Record<string, string> = { accept: 'application/json', 'x-luno': '1', 'x-luno-client': 'mobile', 'user-agent': USER_AGENT };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response | null = null;
  // hálózati hiba esetén a lekérdezéseket (GET) egyszer újrapróbáljuk (mobilhálózaton gyakori az átmeneti kiesés)
  for (let attempt = 0; attempt < (method === 'GET' ? 2 : 1) && !res; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20_000);
    try {
      res = await fetch(SERVER + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'omit', signal: ctl.signal });
    } catch {
      res = null;
      if (attempt === 0 && method === 'GET') await new Promise((r) => setTimeout(r, 600));
    } finally {
      clearTimeout(timer);
    }
  }
  if (!res) { setOffline(true); throw new ApiError(0, 'offline'); }
  setOffline(false);
  const t = res.headers.get('x-luno-token');
  if (t) await setToken(t);
  let data: unknown = null;
  try { data = await res.json(); } catch { /* üres válasz */ }
  if (res.status === 401 && token && path !== '/v1/auth/login') { await setToken(null); onUnauthorized?.(); }
  if (!res.ok) {
    const b = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    throw new ApiError(res.status, String(b?.error || res.status), b);
  }
  return data as T;
}
export const get = <T>(p: string) => api<T>('GET', p);
export const post = <T>(p: string, b?: unknown) => api<T>('POST', p, b ?? {});
export const put = <T>(p: string, b?: unknown) => api<T>('PUT', p, b ?? {});
export const patch = <T>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {});
export const del = <T>(p: string) => api<T>('DELETE', p);

export async function clearSession() {
  if (token) await api('POST', '/v1/auth/logout').catch(() => null);
  await setToken(null);
}
