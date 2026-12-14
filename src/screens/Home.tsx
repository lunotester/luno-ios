import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AlbumCard, ArtistCard, Button, Cover, Empty, Icon, SectionTitle, Shelf, SkeletonShelf } from '../components/ui';
import { Moon } from '../components/Logo';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { t } from '../lib/i18n';
import { mixTitle, useCatalog } from '../store/catalog';
import { useJam } from '../store/jam';
import { usePlayer } from '../store/player';
import { useSession } from '../store/session';
import { useColors, useStyles, type Colors } from '../theme';
import type { Mix, Track } from '../types';

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 16, paddingVertical: 10 },
  brand: { color: C.text, fontSize: 24, fontWeight: '800' as const },
  hello: { color: C.muted, fontSize: 14, marginTop: 2 },
  fab: { position: 'absolute' as const, right: 8, top: 96, width: 38, height: 38, borderRadius: 19, backgroundColor: C.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '600' as const, marginTop: 8 },
  cardSub: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  icons: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 18 },
  dot: { position: 'absolute' as const, top: -2, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: C.ok },
  jamBar: { marginHorizontal: 16, marginBottom: 18, padding: 12, borderRadius: 14, backgroundColor: C.card, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
});

const greeting = () => {
  const h = new Date().getHours();
  return t(h < 5 ? 'greet.night' : h < 11 ? 'greet.morning' : h < 18 ? 'greet.day' : h < 22 ? 'greet.evening' : 'greet.night');
};

export function HomeScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const cat = useCatalog();
  const user = useSession((u) => u.user);
  const jam = useJam((j) => j.jam);
  const openMenu = useTrackMenu();
  const [refreshing, setRefreshing] = useState(false);
  const recent = cat.tracks.slice(0, 15);
  const loading = cat.status === 'loading' && !cat.tracks.length;

  const refresh = async () => { setRefreshing(true); await cat.load(true); setRefreshing(false); };
  const playMix = (m: Mix) => { usePlayer.getState().playList(m.tracks, 0, mixTitle(m)); };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Moon size={30} color={C.text} />
          <View>
            <Text style={s.brand}>Luno</Text>
            {user ? <Text style={s.hello}>{greeting()}, {user.display_name || user.username}</Text> : null}
          </View>
        </View>
        <View style={s.icons}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('home.jam')} hitSlop={12} onPress={() => nav.navigate('Jam')}>
            <Icon name="people-outline" size={25} />
            {jam ? <View style={s.dot} /> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.title')} hitSlop={12} onPress={() => nav.navigate('Settings')}><Icon name="settings-outline" size={24} /></Pressable>
        </View>
      </View>

      {cat.status === 'error' && !cat.tracks.length ? (
        <Empty icon="cloud-offline-outline" title={t('home.error')} text={t('home.error.text')} action={<Button variant="soft" title={t('common.retry')} onPress={() => void cat.load(true)} />} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.text} />}>
          {jam ? (
            <Pressable accessibilityRole="button" onPress={() => nav.navigate('Jam')} style={s.jamBar}>
              <Icon name="people" size={22} color={C.ok} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{t('jam.active')} · {jam.code}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>{jam.host ? t('jam.hostNote') : t('jam.guestNote')}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={C.faint} />
            </Pressable>
          ) : null}
          {loading ? <><SkeletonShelf /><SkeletonShelf /><SkeletonShelf /></> : <>
            <Shelf title={t('home.mixes')} data={cat.mixes} render={(m) => (
              <Pressable accessibilityRole="button" accessibilityLabel={mixTitle(m)} onPress={() => nav.navigate('Mix', { n: m.n })} style={{ width: 140 }}>
                <Cover uri={m.cover} size={140} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('common.play')} style={s.fab} onPress={() => playMix(m)}><Icon name="play" size={18} color={C.accentInk} /></Pressable>
                <Text numberOfLines={1} style={s.cardTitle}>{mixTitle(m)}</Text>
                <Text numberOfLines={1} style={s.cardSub}>{m.artists.join(', ')}</Text>
              </Pressable>
            )} />
            <Shelf title={t('home.albums')} data={cat.albums.slice(0, 24)} render={(a) => <AlbumCard album={a} onPress={() => nav.navigate('Album', { id: a.id })} />} />
            <Shelf title={t('home.saved')} data={cat.saved} render={(a) => <AlbumCard album={a} onPress={() => nav.navigate('Album', { id: a.id })} />} />
            <Shelf title={cat.forYouArtists.length ? (cat.forYouArtists.some((a) => a.reason === 'listened') ? t('home.yourArtists') : t('home.recArtists')) : t('home.artists')} data={cat.forYouArtists.length ? cat.forYouArtists : cat.artists.slice(0, 24)} render={(a) => <ArtistCard artist={a} onPress={() => nav.navigate('Artist', { id: a.id })} />} />
            <Shelf title={t('home.playlists')} data={cat.playlists} render={(p) => (
              <Pressable accessibilityRole="button" onPress={() => nav.navigate('Playlist', { id: p.id, mine: false })} style={{ width: 140 }}>
                <Cover size={140} label={p.name} />
                <Text numberOfLines={1} style={s.cardTitle}>{p.name}</Text>
                <Text numberOfLines={1} style={s.cardSub}>{t('count.tracks', { n: p.tracks })}</Text>
              </Pressable>
            )} />
            {recent.length > 0 && <>
              <SectionTitle>{t('home.recent')}</SectionTitle>
              {recent.map((tr, i) => <TrackRow key={tr.id} track={tr} onMore={openMenu} onPress={() => usePlayer.getState().playList(recent, i, t('home.recent'))} />)}
            </>}
            {!cat.tracks.length && cat.status === 'ready' ? <Empty icon="musical-notes-outline" title={t('home.empty')} /> : null}
          </>}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
