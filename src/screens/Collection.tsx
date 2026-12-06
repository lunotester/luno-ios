// Album / előadó / lista / mix / kedvelt számok – egyetlen közös nézet
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AlbumCard, Button, Cover, Empty, Icon, Shelf } from '../components/ui';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { useCatalog } from '../store/catalog';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { C } from '../theme';
import type { CatAlbum, Track } from '../types';

interface Data { title: string; sub: string; cover: string | null; round?: boolean; tracks: Track[]; albums?: CatAlbum[]; saveKind?: 'album' | 'playlist'; saveId?: number; ownId?: number }

async function tracksByIds(ids: number[]): Promise<Track[]> {
  const out: Track[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    if (part.length) out.push(...(await get<Track[]>(`/v1/tracks?ids=${part.join(',')}`)));
  }
  return out;
}

export function CollectionScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { params } = useRoute<any>();
  const openMenu = useTrackMenu();
  const lib = useLibrary();
  const cat = useCatalog();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const k = params.kind as string;
      if (k === 'album') {
        const a = await get<{ id: number; title: string; year: number | null; artist: { name: string }; cover_url: string | null; tracks: Track[] }>(`/v1/albums/${params.id}`);
        setData({ title: a.title, sub: `${a.artist.name}${a.year ? ` · ${a.year}` : ''}`, cover: a.cover_url, tracks: a.tracks, saveKind: 'album', saveId: a.id });
      } else if (k === 'artist') {
        const a = await get<{ name: string; image_url: string | null; track_count: number; albums: CatAlbum[]; tracks: Track[] }>(`/v1/artists/${params.id}?limit=100`);
        setData({ title: a.name, sub: t('count.tracks', { n: a.track_count }), cover: a.image_url, round: true, tracks: a.tracks, albums: a.albums });
      } else if (k === 'playlist' && params.mine) {
        const p = await get<{ id: number; name: string; track_ids: number[] }>(`/v1/me/playlists/${params.id}`);
        const tr = await tracksByIds(p.track_ids);
        const by = new Map(tr.map((x) => [x.id, x]));
        setData({ title: p.name, sub: t('count.tracks', { n: p.track_ids.length }), cover: tr.find((x) => x.cover_url)?.cover_url ?? null, tracks: p.track_ids.map((id) => by.get(id)).filter(Boolean) as Track[], ownId: p.id });
      } else if (k === 'playlist') {
        const p = await get<{ id: number; name: string; tracks: Track[] }>(`/v1/playlists/${params.id}?limit=500`);
        setData({ title: p.name, sub: t('count.tracks', { n: p.tracks.length }), cover: p.tracks.find((x) => x.cover_url)?.cover_url ?? null, tracks: p.tracks, saveKind: 'playlist', saveId: p.id });
      } else if (k === 'mix') {
        const m = cat.mixes.find((x) => x.n === params.n);
        if (!m) { setError(true); return; }
        setData({ title: t('home.mix', { n: m.n }), sub: m.artists.join(', '), cover: m.cover, tracks: m.tracks });
      } else if (k === 'liked') {
        const tr = await tracksByIds(lib.likes.slice(0, 500));
        const by = new Map(tr.map((x) => [x.id, x]));
        setData({ title: t('lib.liked'), sub: t('count.tracks', { n: lib.likes.length }), cover: null, tracks: lib.likes.map((id) => by.get(id)).filter(Boolean) as Track[] });
      }
    } catch { setError(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.kind, params.id, params.n, params.mine]);
  useEffect(() => { void load(); }, [load]);

  // kedvelések nézetben a kedvelés visszavonása azonnal kikerül a listából
  const tracks = params.kind === 'liked' && data ? data.tracks.filter((x) => lib.likedSet.has(x.id)) : data?.tracks ?? [];
  const play = (i: number, shuffleOn?: boolean) => data && usePlayer.getState().playList(tracks, i, data.title, shuffleOn);
  const saved = data?.saveKind && data.saveId ? lib.isSaved(data.saveKind, data.saveId) : false;

  const header = data ? (
    <View>
      <View style={s.hero}>
        {params.kind === 'liked' ? <View style={[s.heart]}><Icon name="heart" size={64} color={C.bg} /></View> : <Cover uri={data.cover} size={200} round={data.round} label={data.title} />}
        <Text style={s.title}>{data.title}</Text>
        <Text style={s.sub}>{data.sub}</Text>
        <View style={s.actions}>
          <Button title={t('common.play')} icon="play" onPress={() => play(0, false)} disabled={!tracks.length} style={{ flex: 1 }} />
          <Button title={t('common.shuffle')} icon="shuffle" variant="soft" onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} disabled={!tracks.length} style={{ flex: 1 }} />
          {data.saveKind && data.saveId ? <Pressable hitSlop={8} style={s.round} onPress={() => void lib.toggleSave(data.saveKind!, data.saveId!).catch(() => Alert.alert('Luno', t('err.limit')))}>
            <Icon name={saved ? 'bookmark' : 'bookmark-outline'} size={22} />
          </Pressable> : null}
          {data.ownId ? <Pressable hitSlop={8} style={s.round} onPress={() => Alert.alert(data.title, undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('track.removeFromList'), style: 'destructive', onPress: () => { void lib.deletePlaylist(data.ownId!).then(() => nav.goBack()); } },
          ])}><Icon name="trash-outline" size={21} /></Pressable> : null}
        </View>
      </View>
      {data.albums && data.albums.length > 0 ? <View style={{ marginTop: 8 }}><Shelf title={t('home.albums')} data={data.albums} render={(a) => <AlbumCard album={a} width={128} onPress={() => nav.push('Album', { id: a.id })} />} /></View> : null}
    </View>
  ) : null;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Pressable onPress={() => nav.goBack()} hitSlop={12} style={s.back}><Icon name="chevron-back" size={28} /></Pressable>
      {error ? <Empty title={t('home.error')} action={<Button variant="soft" title={t('common.retry')} onPress={() => void load()} />} /> : !data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.text} /></View>
      ) : (
        <FlatList data={tracks} keyExtractor={(x, i) => `${x.id}-${i}`} ListHeaderComponent={header ?? undefined} contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={<Text style={{ color: C.muted, textAlign: 'center', padding: 30 }}>{t('lib.empty')}</Text>}
          renderItem={({ item, index }) => (
            <TrackRow track={item} cover={params.kind !== 'album'} index={item.track_no ?? index + 1}
              onMore={(tr) => openMenu(tr, data.ownId ? { playlistId: data.ownId, onRemoved: () => void load() } : undefined)}
              onPress={() => play(index, false)} />
          )} />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  back: { paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  hero: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  title: { color: C.text, fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 10 },
  sub: { color: C.muted, fontSize: 14, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14, alignItems: 'center', width: '100%' },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.card3, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 200, height: 200, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
