import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AlbumCard, ArtistCard, Button, Chip, Empty, Icon, SectionTitle, Shelf, SkeletonRows } from '../components/ui';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { usePlayer } from '../store/player';
import { R, useColors, useStyles, type Colors } from '../theme';
import type { CatAlbum, CatArtist, Track } from '../types';

interface Result { tracks: Track[]; albums: CatAlbum[]; artists: CatArtist[] }
type Filter = 'all' | 'tracks' | 'albums' | 'artists';
const RECENT_KEY = 'luno.search.recent';

const styles = (C: Colors) => ({
  h1: { color: C.text, fontSize: 30, fontWeight: '800' as const, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  box: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, height: 46, borderRadius: R.md, backgroundColor: C.card },
  input: { flex: 1, color: C.text, fontSize: 16, height: 46 },
  chips: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  recentRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});

export function SearchScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const openMenu = useTrackMenu();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [recent, setRecent] = useState<string[]>([]);
  const seq = useRef(0);

  useEffect(() => { void AsyncStorage.getItem(RECENT_KEY).then((v) => { if (v) setRecent(JSON.parse(v) as string[]); }).catch(() => {}); }, []);
  const remember = (term: string) => {
    const list = [term, ...recent.filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 8);
    setRecent(list);
    void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(list)).catch(() => {});
  };
  const clearRecent = () => { setRecent([]); void AsyncStorage.removeItem(RECENT_KEY).catch(() => {}); };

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
  const show = (f: Filter) => filter === 'all' || filter === f;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Text accessibilityRole="header" style={s.h1}>{t('tab.search')}</Text>
      <View style={s.box}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('search.ph')} placeholderTextColor={C.faint} style={s.input} autoCorrect={false} autoCapitalize="none"
          returnKeyType="search" clearButtonMode="while-editing" onSubmitEditing={() => { const v = q.trim(); if (v) remember(v); Keyboard.dismiss(); }} accessibilityLabel={t('tab.search')} />
        {busy ? <ActivityIndicator color={C.muted} /> : null}
      </View>

      {!q.trim() ? (
        recent.length ? (
          <ScrollView keyboardShouldPersistTaps="handled">
            <SectionTitle right={<Pressable accessibilityRole="button" onPress={clearRecent} hitSlop={10}><Text style={{ color: C.muted, fontWeight: '600' }}>{t('search.clear')}</Text></Pressable>}>{t('search.recent')}</SectionTitle>
            {recent.map((r) => (
              <Pressable key={r} accessibilityRole="button" onPress={() => setQ(r)} style={({ pressed }) => [s.recentRow, pressed && { backgroundColor: C.hover }]}>
                <Icon name="time-outline" size={20} color={C.muted} />
                <Text style={{ color: C.text, fontSize: 16, flex: 1 }}>{r}</Text>
                <Icon name="arrow-up-outline" size={18} color={C.faint} />
              </Pressable>
            ))}
          </ScrollView>
        ) : <Empty icon="search-outline" title={t('search.hint')} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
            {(['all', 'tracks', 'albums', 'artists'] as Filter[]).map((f) => <Chip key={f} label={f === 'all' ? t('search.all') : t(`search.${f}` as 'search.tracks')} on={filter === f} onPress={() => setFilter(f)} />)}
          </ScrollView>
          {!res ? <SkeletonRows /> : empty ? <Empty icon="sad-outline" title={t('search.empty')} text={t('search.noText')} action={<Button variant="soft" title={t('search.clear')} onPress={() => setQ('')} />} /> : (
            <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" onScrollBeginDrag={Keyboard.dismiss} contentContainerStyle={{ paddingBottom: 24 }}>
              {show('artists') && <Shelf title={t('search.artists')} data={res.artists} render={(a) => <ArtistCard artist={a} width={104} onPress={() => { remember(q.trim()); nav.navigate('Artist', { id: a.id }); }} />} />}
              {show('albums') && <Shelf title={t('search.albums')} data={res.albums} render={(a) => <AlbumCard album={a} width={128} onPress={() => { remember(q.trim()); nav.navigate('Album', { id: a.id }); }} />} />}
              {show('tracks') && res.tracks.length > 0 && <>
                <SectionTitle>{t('search.tracks')}</SectionTitle>
                {res.tracks.map((tr, i) => <TrackRow key={tr.id} track={tr} onMore={openMenu} onPress={() => { remember(q.trim()); usePlayer.getState().playList(res.tracks, i, t('tab.search')); }} />)}
              </>}
            </ScrollView>
          )}
        </>
      )}
    </SafeAreaView>
  );
}
