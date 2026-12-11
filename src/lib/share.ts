// Listák megosztása (ingyenes) és közös szerkesztése (Plus): link, meghívó, kilépés, mentés a könyvtárba
import { Share } from 'react-native';
import { ApiError, del, get, post, put, serverUrl } from './api';
import { t, type Key } from './i18n';
import { useLibrary } from '../store/library';
import { useSession } from '../store/session';
import { confirmNative, toast } from '../store/ui';
import type { PlaylistOwner } from '../types';

export const shareUrl = (code: string, invite?: string | null) => `${serverUrl().replace(/\/+$/, '')}/p/${code}${invite ? `?invite=${invite}` : ''}`;
// Luno megosztási link felismerése: -> { code, invite }
export function parseShareLink(text: string): { code: string; invite: string } | null {
  const m = /(?:^|\/)(?:p|shared)\/([A-Za-z0-9]{6,16})(?:\?(?:.*&)?invite=([A-Za-z0-9]{6,16}))?/.exec(String(text || '').trim());
  return m ? { code: m[1], invite: m[2] || '' } : null;
}

export interface PlaylistInfo {
  id: number; name: string; share_code: string | null; collab: boolean; invite_code: string | null; is_owner: boolean; can_edit: boolean;
  owner: PlaylistOwner; member_list: PlaylistOwner[]; track_ids: number[];
}
export const playlistInfo = (id: number) => get<PlaylistInfo>(`/v1/me/playlists/${id}/info`);

export const isPlus = () => {
  const u = useSession.getState().user;
  return !!u && u.plan === 'plus' && (!u.plus_until || new Date(String(u.plus_until).replace(' ', 'T')) > new Date());
};

export function failToast(e: unknown) {
  const code = e instanceof ApiError ? e.code : '';
  if (e instanceof ApiError && e.offline) toast(t('err.offline'), 'error');
  else if (code === 'limit') toast(t('err.limit'), 'error');
  else if (['plus_required', 'invite_invalid', 'collab_paused', 'not_found'].includes(code)) toast(t(`share.err.${code}` as Key), 'error');
  else if (e instanceof ApiError && e.status === 404) toast(t('err.oldServer'), 'error');
  else toast(t('err.generic'), 'error');
}

// a rendszer megosztó lapja (Üzenetek, Discord, AirDrop, vágólap…)
async function send(message: string, url: string) {
  try { await Share.share({ message: `${message}\n${url}`, url }); } catch { /* a felhasználó bezárta */ }
}

export async function shareLinkFlow(id: number, name: string, code?: string | null): Promise<string | null> {
  try {
    const c = code || (await post<{ code: string }>(`/v1/me/playlists/${id}/share`)).code;
    if (!code) void useLibrary.getState().loadPlaylists();
    await send(name, shareUrl(c));
    return c;
  } catch (e) { failToast(e); return null; }
}
export async function stopSharingFlow(id: number): Promise<boolean> {
  if (!(await confirmNative({ title: t('share.stop'), text: t('share.stopText'), ok: t('share.stop'), danger: true }))) return false;
  try { await del(`/v1/me/playlists/${id}/share`); await useLibrary.getState().loadPlaylists(); toast(t('share.stopped'), 'ok'); return true; }
  catch (e) { failToast(e); return false; }
}
// közös szerkesztés bekapcsolása (Plus): a meghívót a megosztó lap küldi
export async function enableCollabFlow(id: number, name: string, reset = false): Promise<{ code: string; invite_code: string } | null> {
  if (!isPlus()) { toast(t('share.plusText'), 'info'); return null; }
  try {
    const r = await post<{ code: string; invite_code: string }>(`/v1/me/playlists/${id}/collab`, { on: true, reset });
    await useLibrary.getState().loadPlaylists();
    await send(name, shareUrl(r.code, r.invite_code));
    return r;
  } catch (e) { failToast(e); return null; }
}
export async function sendInviteFlow(name: string, code: string, invite: string) { await send(name, shareUrl(code, invite)); }
export async function disableCollabFlow(id: number): Promise<boolean> {
  if (!(await confirmNative({ title: t('share.collabOff'), text: t('share.collabOffText'), ok: t('share.collabOff'), danger: true }))) return false;
  try { await post(`/v1/me/playlists/${id}/collab`, { on: false }); await useLibrary.getState().loadPlaylists(); toast(t('share.collabStopped'), 'ok'); return true; }
  catch (e) { failToast(e); return false; }
}
export async function removeMemberFlow(id: number, userId: number, name: string): Promise<boolean> {
  if (!(await confirmNative({ title: t('share.removeMember'), text: t('share.removeMemberText', { name }), ok: t('common.delete'), danger: true }))) return false;
  try { await del(`/v1/me/playlists/${id}/members/${userId}`); toast(t('share.memberRemoved', { name }), 'ok'); return true; }
  catch (e) { failToast(e); return false; }
}
export async function leavePlaylistFlow(id: number, name: string): Promise<boolean> {
  const me = useSession.getState().user?.id;
  if (!me) return false;
  if (!(await confirmNative({ title: t('share.leave'), text: t('share.leaveText', { name }), ok: t('share.leave'), danger: true }))) return false;
  try { await del(`/v1/me/playlists/${id}/members/${me}`); await useLibrary.getState().loadShared(); toast(t('share.left'), 'ok'); return true; }
  catch (e) { failToast(e); return false; }
}
// megosztott lista mentése a könyvtárba / eltávolítása (ingyenes)
export async function toggleSavedSharedFlow(code: string, saved: boolean): Promise<boolean> {
  try {
    if (saved) await del(`/v1/shared/${code}/save`); else await put(`/v1/shared/${code}/save`);
    await useLibrary.getState().loadShared();
    toast(t(saved ? 'lib.unsaved' : 'lib.saved'), 'ok');
    return !saved;
  } catch (e) { failToast(e); return saved; }
}
export async function joinSharedFlow(code: string, invite: string): Promise<number | null> {
  try { const r = await post<{ id: number }>(`/v1/shared/${code}/join`, { invite }); await useLibrary.getState().loadShared(); toast(t('share.joined'), 'ok'); return r.id; }
  catch (e) { failToast(e); return null; }
}
