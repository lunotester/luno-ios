import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AlbumCard, ArtistCard, Button, Cover, Empty, Icon, Shelf } from '../components/ui';
import { Moon } from '../components/Logo';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { useCatalog } from '../store/catalog';
import { usePlayer } from '../store/player';
import { C } from '../theme';
import type { Track } from '../types';

export function HomeScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const cat = useCatalog();
  const openMenu = useTrackMenu();
  const [refreshing, setRefreshing] = useState(false);
  const recent = cat.tracks.slice(0, 15);

  const playAlbum = async (id: number, title: string) => {
    try { const a = await get<{ tracks: Track[] }>(`/v1/albums/${id}`); usePlayer.getState().playList(a.tracks, 0, title); } catch { /* */ }
  };
  const refresh = async () => { setRefreshing(true); await cat.load(true); setRefreshing(false); };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Moon size={28} /><Text style={s.brand}>Luno</Text></View>
        <Pressable hitSlop={12} onPress={() => nav.navigate('Settings')}><Icon name="settings-outline" size={24} /></Pressable>
      </View>
      {cat.status === 'error' && !cat.tracks.length ? (
        <Empty title={t('home.error')} action={<Button variant="soft" title={t('common.retry')} onPress={() => void cat.load(true)} />} />
      ) : cat.status === 'loading' && !cat.tracks.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.text} /></View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.text} />}>
          <Shelf title={t('home.mixes')} data={cat.mixes} render={(m) => (
            <Pressable onPress={() => nav.navigate('Mix', { n: m.n })} style={{ width: 140 }}>
              <Cover uri={m.cover} size={140} />
              <Pressable style={s.fab} onPress={() => usePlayer.getState().playList(m.tracks, 0, t('home.mix', { n: m.n }))}><Icon name="play" size={18} color={C.accentInk} /></Pressable>
              <Text numberOfLines={1} style={s.cardTitle}>{t('home.mix', { n: m.n })}</Text>
              <Text numberOfLines={1} style={s.cardSub}>{m.artists.join(', ')}</Text>
            </Pressable>
          )} />
          <Shelf title={t('home.albums')} data={cat.albums.slice(0, 24)} render={(a) => <AlbumCard album={a} onPress={() => nav.navigate('Album', { id: a.id })} />} />
          <Shelf title={t('home.saved')} data={cat.saved} render={(a) => <AlbumCard album={a} onPress={() => nav.navigate('Album', { id: a.id })} />} />
          <Shelf title={t('home.artists')} data={cat.artists.slice(0, 24)} render={(a) => <ArtistCard artist={a} onPress={() => nav.navigate('Artist', { id: a.id })} />} />
          <Shelf title={t('home.playlists')} data={cat.playlists} render={(p) => (
            <Pressable onPress={() => nav.navigate('Playlist', { id: p.id, mine: false })} style={{ width: 140 }}>
              <Cover size={140} label={p.name} />
              <Text numberOfLines={1} style={s.cardTitle}>{p.name}</Text>
              <Text numberOfLines={1} style={s.cardSub}>{t('count.tracks', { n: p.tracks })}</Text>
            </Pressable>
          )} />
          {recent.length > 0 && <>
            <Text style={s.h2}>{t('home.recent')}</Text>
            {recent.map((tr, i) => <TrackRow key={tr.id} track={tr} onMore={openMenu} onPress={() => usePlayer.getState().playList(recent, i, t('home.recent'))} />)}
          </>}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  brand: { color: C.text, fontSize: 24, fontWeight: '800' },
  h2: { color: C.text, fontSize: 20, fontWeight: '700', paddingHorizontal: 16, marginBottom: 8 },
  fab: { position: 'absolute', right: 8, top: 96, width: 38, height: 38, borderRadius: 19, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '600', marginTop: 8 },
  cardSub: { color: C.muted, fontSize: 12.5, marginTop: 2 },
});
