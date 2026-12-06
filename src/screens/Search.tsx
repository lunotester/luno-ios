import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AlbumCard, ArtistCard, Empty, Icon, Shelf } from '../components/ui';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { usePlayer } from '../store/player';
import { C, R } from '../theme';
import type { CatAlbum, CatArtist, Track } from '../types';

interface Result { tracks: Track[]; albums: CatAlbum[]; artists: CatArtist[] }

export function SearchScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const openMenu = useTrackMenu();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (!query) { setRes(null); setBusy(false); return; }
    setBusy(true);
    const id = ++seq.current;
    const h = setTimeout(async () => {
      try {
        const r = await get<Result>(`/v1/search?q=${encodeURIComponent(query)}&limit=20`);
        if (id === seq.current) setRes(r);
      } catch { if (id === seq.current) setRes({ tracks: [], albums: [], artists: [] }); }
      finally { if (id === seq.current) setBusy(false); }
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const empty = res && !res.tracks.length && !res.albums.length && !res.artists.length;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Text style={s.h1}>{t('tab.search')}</Text>
      <View style={s.box}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('search.ph')} placeholderTextColor={C.faint} style={s.input} autoCorrect={false} autoCapitalize="none" returnKeyType="search" clearButtonMode="while-editing" />
        {busy ? <ActivityIndicator color={C.muted} /> : null}
      </View>
      {!res ? <Empty title={t('search.hint')} /> : empty ? <Empty title={t('search.empty')} /> : (
        <ScrollView keyboardDismissMode="on-drag" onScrollBeginDrag={Keyboard.dismiss} contentContainerStyle={{ paddingBottom: 24 }}>
          <Shelf title={t('search.artists')} data={res.artists} render={(a) => <ArtistCard artist={a} width={104} onPress={() => nav.navigate('Artist', { id: a.id })} />} />
          <Shelf title={t('search.albums')} data={res.albums} render={(a) => <AlbumCard album={a} width={128} onPress={() => nav.navigate('Album', { id: a.id })} />} />
          {res.tracks.length > 0 && <>
            <Text style={s.h2}>{t('search.tracks')}</Text>
            {res.tracks.map((tr, i) => <TrackRow key={tr.id} track={tr} onMore={openMenu} onPress={() => usePlayer.getState().playList(res.tracks, i, t('tab.search'))} />)}
          </>}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  h1: { color: C.text, fontSize: 30, fontWeight: '800', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  h2: { color: C.text, fontSize: 20, fontWeight: '700', paddingHorizontal: 16, marginBottom: 8 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 14, paddingHorizontal: 14, height: 46, borderRadius: R.md, backgroundColor: C.card },
  input: { flex: 1, color: C.text, fontSize: 16 },
});
void Pressable;
