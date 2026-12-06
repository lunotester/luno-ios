import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Cover, Empty, Icon } from '../components/ui';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { useCatalog } from '../store/catalog';
import { useLibrary } from '../store/library';
import { C } from '../theme';
import type { CatAlbum } from '../types';

export function LibraryScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const lib = useLibrary();
  const cat = useCatalog();
  const [albums, setAlbums] = useState<CatAlbum[]>([]);
  const savedAlbumIds = lib.saves.filter((x) => x.kind === 'album').map((x) => x.ref_id);
  const savedLists = lib.saves.filter((x) => x.kind === 'playlist').map((x) => x.ref_id);
  const key = savedAlbumIds.join(',');

  useEffect(() => {
    let alive = true;
    void Promise.all(savedAlbumIds.slice(0, 40).map((id) => get<CatAlbum>(`/v1/albums/${id}`).catch(() => null)))
      .then((r) => { if (alive) setAlbums(r.filter(Boolean) as CatAlbum[]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const Row = ({ title, sub, cover, icon, onPress, round }: { title: string; sub?: string; cover?: string | null; icon?: 'heart'; onPress: () => void; round?: boolean }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.hover }]}>
      {icon ? <View style={s.heart}><Icon name="heart" size={22} color={C.bg} /></View> : <Cover uri={cover} size={54} label={title} round={round} />}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={s.rowTitle}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={s.rowSub}>{sub}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={C.faint} />
    </Pressable>
  );

  const nothing = !lib.playlists.length && !albums.length && !lib.likes.length && !savedLists.length;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Text style={s.h1}>{t('lib.title')}</Text>
        <Pressable hitSlop={12} onPress={() => nav.navigate('Settings')}><Icon name="settings-outline" size={24} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Row icon="heart" title={t('lib.liked')} sub={t('count.tracks', { n: lib.likes.length })} onPress={() => nav.navigate('Liked')} />
        {lib.playlists.map((p) => <Row key={`p${p.id}`} title={p.name} sub={`${t('kind.playlist')} · ${t('count.tracks', { n: p.tracks ?? 0 })}`} onPress={() => nav.navigate('Playlist', { id: p.id, mine: true })} />)}
        {savedLists.map((id) => {
          const p = cat.playlists.find((x) => x.id === id);
          return p ? <Row key={`s${id}`} title={p.name} sub={`${t('kind.playlist')} · ${t('count.tracks', { n: p.tracks })}`} onPress={() => nav.navigate('Playlist', { id, mine: false })} /> : null;
        })}
        {albums.map((a) => <Row key={`a${a.id}`} title={a.title} cover={a.cover_url} sub={`${t('kind.album')} · ${a.artist.name}`} onPress={() => nav.navigate('Album', { id: a.id })} />)}
        {nothing && lib.loaded ? <Empty title={t('lib.empty')} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  h1: { color: C.text, fontSize: 30, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8 },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: '600' },
  rowSub: { color: C.muted, fontSize: 13, marginTop: 1 },
  heart: { width: 54, height: 54, borderRadius: 8, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
