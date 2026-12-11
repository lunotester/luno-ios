import { create } from 'zustand';
import { ApiError, api, clearSession, get, hasToken, initApi, setUnauthorizedHandler } from '../lib/api';
import type { Me } from '../types';

interface SessionState {
  ready: boolean;
  user: Me | null;
  boot: () => Promise<void>;
  login: (login: string, password: string) => Promise<{ twofa: string } | null>;
  twofa: (ticket: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const useSession = create<SessionState>((set, getS) => ({
  ready: false,
  user: null,
  boot: async () => {
    await initApi();
    setUnauthorizedHandler(() => set({ user: null }));
    if (hasToken()) {
      try { set({ user: (await get<{ user: Me }>('/v1/me')).user }); } catch (e) {
        // hálózati hiba: a token marad, de felhasználó nélkül nem lépünk be; érvénytelen token: a kliens már törölte
        if (!(e instanceof ApiError && e.status === 401)) { /* offline */ }
      }
    }
    set({ ready: true });
  },
  login: async (login, password) => {
    const r = await api<{ user?: Me; twofa?: boolean; ticket?: string }>('POST', '/v1/auth/login', { email: login, password });
    if (r.twofa && r.ticket) return { twofa: r.ticket };
    if (r.user) set({ user: r.user });
    return null;
  },
  twofa: async (ticket, code) => {
    const r = await api<{ user: Me }>('POST', '/v1/auth/2fa', { ticket, code });
    set({ user: r.user });
  },
  refresh: async () => {
    try { set({ user: (await get<{ user: Me }>('/v1/me')).user }); } catch { /* marad a régi */ }
  },
  logout: async () => {
    await clearSession();
    set({ user: null });
    void getS;
  },
}));
