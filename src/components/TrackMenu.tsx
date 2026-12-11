// Szám menü (alsó lap): kedvelés, listához adás, sor, ugrás az albumra / előadóra
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Cover, Row, Sheet, type IconName } from './ui';
import { artistNames } from '../lib/format';
import { t } from '../lib/i18n';
import { navigate } from '../navRef';
import { failToast } from '../lib/share';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { haptic, toast } from '../store/ui';
import { R, useColors } from '../theme';
import type { Track } from '../types';

interface Opts { playlistId?: number; onRemoved?: () => void }
interface Ctx { open: (t: Track, opts?: Opts) => void }
const MenuCtx = createContext<Ctx>({ open: () => {} });
export const useTrackMenu = () => useContext(MenuCtx).open;

type Mode = 'menu' | 'lists';
export function TrackMenuProvider({ children }: { children: ReactNode }) {
  const C = useColors();
  const [track, setTrack] = useState<Track | null>(null);
  const [opts, setOpts] = useState<Opts>({});
  const [mode, setMode] = useState<Mode>('menu');
  const [newName, setNewName] = useState('');
  const lib = useLibrary();
  const open = useCallback((tr: Track, o?: Opts) => { setTrack(tr); setOpts(o || {}); setMode('menu'); setNewName(''); }, []);
  const close = () => setTrack(null);

  const item = (icon: IconName, label: string, onPress: () => void, danger?: boolean) => <Row icon={icon} label={label} onPress={onPress} danger={danger} />;
  const liked = track ? lib.likedSet.has(track.id) : false;

  return (
    <MenuCtx.Provider value={{ open }}>
      {children}
      <Sheet visible={!!track} onClose={close}>
        {track ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.line2, marginBottom: 6 }}>
              <Cover uri={track.cover_url} size={52} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>{track.title}</Text>
                <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13 }}>{artistNames(track)}</Text>
              </View>
            </View>
            {mode === 'menu' ? (
              <View>
                {item(liked ? 'heart' : 'heart-outline', liked ? t('track.unlike') : t('track.like'), () => {
                  haptic('ok');
                  lib.toggleLike(track.id).then(() => toast(t(liked ? 'track.unliked' : 'track.liked'), 'ok')).catch(failToast);
                  close();
                })}
                {item('add-circle-outline', t('track.addTo'), () => setMode('lists'))}
                {item('play-forward-outline', t('track.playNext'), () => { usePlayer.getState().playNext(track); toast(t('track.nextQueued'), 'ok'); close(); })}
                {item('list-outline', t('track.addQueue'), () => { usePlayer.getState().addToQueue(track); toast(t('track.queued'), 'ok'); close(); })}
                {track.album ? item('disc-outline', t('track.goAlbum'), () => { close(); navigate('Album', { id: track.album!.id }); }) : null}
                {track.artists[0] && track.artists[0].id > 0 ? item('person-outline', t('track.goArtist'), () => { close(); navigate('Artist', { id: track.artists[0].id }); }) : null}
                {opts.playlistId ? item('remove-circle-outline', t('track.removeFromList'), () => {
                  lib.removeFromPlaylist(opts.playlistId!, track.id).then(() => opts.onRemoved?.()).catch(failToast);
                  close();
                }, true) : null}
              </View>
            ) : (
              <View style={{ maxHeight: 380 }}>
                <View style={{ flexDirection: 'row', gap: 10, padding: 14, alignItems: 'center' }}>
                  <TextInput value={newName} onChangeText={setNewName} placeholder={t('lib.name')} placeholderTextColor={C.faint} maxLength={100}
                    style={{ flex: 1, height: 44, borderRadius: R.sm, backgroundColor: C.card2, color: C.text, paddingHorizontal: 12, fontSize: 15 }} />
                  <Pressable disabled={!newName.trim()} onPress={async () => {
                    try {
                      const p = await lib.createPlaylist(newName.trim());
                      await lib.addToPlaylist(p.id, track.id);
                      toast(t('track.addedTo', { name: p.name }), 'ok'); close();
                    } catch (e) { failToast(e); }
                  }} style={{ height: 44, paddingHorizontal: 16, borderRadius: R.sm, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', opacity: newName.trim() ? 1 : 0.4 }}>
                    <Text style={{ color: C.accentInk, fontWeight: '700' }}>{t('lib.create')}</Text>
                  </Pressable>
                </View>
                <FlatList data={lib.playlists} keyExtractor={(p) => String(p.id)} keyboardShouldPersistTaps="handled" renderItem={({ item: p }) => (
                  <Row icon="musical-notes-outline" label={p.name} sub={t('count.tracks', { n: p.tracks ?? 0 })} onPress={async () => {
                    try { await lib.addToPlaylist(p.id, track.id); toast(t('track.addedTo', { name: p.name }), 'ok'); close(); } catch (e) { failToast(e); }
                  }} />
                )} />
              </View>
            )}
          </>
        ) : null}
      </Sheet>
    </MenuCtx.Provider>
  );
}
