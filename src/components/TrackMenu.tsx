// Szám menü (alsó lap): kedvelés, listához adás, sor, ugrás az albumra / előadóra
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Cover, Icon, type IconName } from './ui';
import { artistNames } from '../lib/format';
import { t } from '../lib/i18n';
import { ApiError } from '../lib/api';
import { navigate } from '../navRef';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { C, R } from '../theme';
import type { Track } from '../types';

interface Ctx { open: (t: Track, opts?: { playlistId?: number; onRemoved?: () => void }) => void }
const MenuCtx = createContext<Ctx>({ open: () => {} });
export const useTrackMenu = () => useContext(MenuCtx).open;

type Mode = 'menu' | 'lists';
export function TrackMenuProvider({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<Track | null>(null);
  const [opts, setOpts] = useState<{ playlistId?: number; onRemoved?: () => void }>({});
  const [mode, setMode] = useState<Mode>('menu');
  const [newName, setNewName] = useState('');
  const lib = useLibrary();
  const open = useCallback((tr: Track, o?: { playlistId?: number; onRemoved?: () => void }) => { setTrack(tr); setOpts(o || {}); setMode('menu'); setNewName(''); }, []);
  const close = () => setTrack(null);
  const fail = (e: unknown) => Alert.alert('Luno', e instanceof ApiError && e.code === 'limit' ? t('err.limit') : t('auth.generic'));

  const Item = ({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [s.item, pressed && { backgroundColor: C.hover }]}>
      <Icon name={icon} size={21} color={color || C.text} />
      <Text style={[s.itemText, color ? { color } : null]}>{label}</Text>
    </Pressable>
  );

  const liked = track ? lib.likedSet.has(track.id) : false;
  return (
    <MenuCtx.Provider value={{ open }}>
      {children}
      <Modal visible={!!track} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close} />
        {track ? (
          <View style={s.sheet}>
            <View style={s.grab} />
            <View style={s.head}>
              <Cover uri={track.cover_url} size={52} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={s.headTitle}>{track.title}</Text>
                <Text numberOfLines={1} style={s.headSub}>{artistNames(track)}</Text>
              </View>
            </View>
            {mode === 'menu' ? (
              <View>
                <Item icon={liked ? 'heart' : 'heart-outline'} color={liked ? C.bad : undefined} label={liked ? t('track.unlike') : t('track.like')}
                  onPress={() => { void Haptics.selectionAsync(); lib.toggleLike(track.id).catch(fail); close(); }} />
                <Item icon="add-circle-outline" label={t('track.addTo')} onPress={() => setMode('lists')} />
                <Item icon="play-forward-outline" label={t('track.playNext')} onPress={() => { usePlayer.getState().playNext(track); close(); }} />
                <Item icon="list-outline" label={t('track.addQueue')} onPress={() => { usePlayer.getState().addToQueue(track); close(); }} />
                {track.album ? <Item icon="disc-outline" label={t('track.goAlbum')} onPress={() => { close(); navigate('Album', { id: track.album!.id }); }} /> : null}
                {track.artists[0] && track.artists[0].id > 0 ? <Item icon="person-outline" label={t('track.goArtist')} onPress={() => { close(); navigate('Artist', { id: track.artists[0].id }); }} /> : null}
                {opts.playlistId ? <Item icon="remove-circle-outline" color={C.bad} label={t('track.removeFromList')}
                  onPress={() => { lib.removeFromPlaylist(opts.playlistId!, track.id).then(() => opts.onRemoved?.()).catch(fail); close(); }} /> : null}
              </View>
            ) : (
              <View style={{ maxHeight: 360 }}>
                <View style={s.newRow}>
                  <TextInput value={newName} onChangeText={setNewName} placeholder={t('lib.name')} placeholderTextColor={C.faint} style={s.input} maxLength={100} />
                  <Pressable disabled={!newName.trim()} onPress={async () => {
                    try { const p = await lib.createPlaylist(newName.trim()); await lib.addToPlaylist(p.id, track.id); close(); } catch (e) { fail(e); }
                  }} style={[s.create, !newName.trim() && { opacity: 0.4 }]}><Text style={{ color: C.accentInk, fontWeight: '700' }}>{t('lib.create')}</Text></Pressable>
                </View>
                <FlatList data={lib.playlists} keyExtractor={(p) => String(p.id)} renderItem={({ item }) => (
                  <Item icon="musical-notes-outline" label={item.name} onPress={async () => { try { await lib.addToPlaylist(item.id, track.id); close(); } catch (e) { fail(e); } }} />
                )} />
              </View>
            )}
          </View>
        ) : null}
      </Modal>
    </MenuCtx.Provider>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 34, paddingTop: 8 },
  grab: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: C.line2, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2, marginBottom: 6 },
  headTitle: { color: C.text, fontSize: 16, fontWeight: '600' },
  headSub: { color: C.muted, fontSize: 13 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 13 },
  itemText: { color: C.text, fontSize: 16 },
  newRow: { flexDirection: 'row', gap: 10, padding: 14, alignItems: 'center' },
  input: { flex: 1, height: 42, borderRadius: R.sm, backgroundColor: C.card2, color: C.text, paddingHorizontal: 12, fontSize: 15 },
  create: { height: 42, paddingHorizontal: 16, borderRadius: R.sm, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
