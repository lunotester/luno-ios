import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Button, Chip, Cover, Empty, Icon } from '../components/ui';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { failToast, joinSharedFlow, parseShareLink } from '../lib/share';
import { useCatalog } from '../store/catalog';
import { useLibrary } from '../store/library';
import { useOffline } from '../store/offline';
import { usePlayer } from '../store/player';
import { useSettings } from '../store/settings';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { promptDialog, toast } from '../store/ui';
import { useColors, useStyles, type Colors } from '../theme';
import type { CatAlbum } from '../types';

type Filter = 'all' | 'lists' | 'albums' | 'shared' | 'offline';

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  h1: { color: C.text, fontSize: 30, fontWeight: '800' as const },
  icons: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 18 },
  chips: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingHorizontal: 16, paddingVertical: 8, minHeight: 66 },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: '600' as const },
  rowSub: { color: C.muted, fontSize: 13, marginTop: 1 },
  heart: { width: 54, height: 54, borderRadius: 8, backgroundColor: C.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
});

export function LibraryScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const lib = useLibrary();
  const cat = useCatalog();
  const [albums, setAlbums] = useState<CatAlbum[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const cacheEnabled = useSettings((x) => x.cacheEnabled);
  const openMenu = useTrackMenu();
  const offlineIds = useOffline((o) => o.ids);
  const offlineMeta = useOffline((o) => o.meta);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const offlineTracks = useMemo(() => useOffline.getState().tracks(), [offlineIds, offlineMeta]);
  useEffect(() => { useOffline.getState().refresh(); }, []);
  const [refreshing, setRefreshing] = useState(false);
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

  const refresh = useCallback(async () => { setRefreshing(true); await lib.load(); setRefreshing(false); }, [lib]);

  const newList = async () => {
    const name = await promptDialog({ title: t('lib.newList'), ok: t('lib.create'), placeholder: t('lib.name'), max: 100 });
    if (!name) return;
    try { const p = await lib.createPlaylist(name); toast(t('lib.created'), 'ok'); nav.navigate('Playlist', { id: p.id, mine: true }); } catch (e) { failToast(e); }
  };
  const joinLink = async () => {
    const raw = await promptDialog({ title: t('lib.joinLink'), text: t('lib.joinText'), ok: t('jam.join'), placeholder: t('lib.joinPh'), url: true, max: 300 });
    if (!raw) return;
    const link = parseShareLink(raw);
    if (!link) { toast(t('lib.badLink'), 'error'); return; }
    if (link.invite) {
      const id = await joinSharedFlow(link.code, link.invite);
      if (id) nav.navigate('Playlist', { id, mine: true });
    } else nav.navigate('Shared', { code: link.code, invite: '' });
  };

  const Row = ({ title, sub, cover, icon, onPress, round }: { title: string; sub?: string; cover?: string | null; icon?: 'heart'; onPress: () => void; round?: boolean }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}${sub ? `, ${sub}` : ''}`} onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.hover }]}>
      {icon ? <View style={s.heart}><Icon name="heart" size={22} color={C.bg} /></View> : <Cover uri={cover} size={54} label={title} round={round} />}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={s.rowTitle}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={s.rowSub}>{sub}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={C.faint} />
    </Pressable>
  );

  const sharedRows = useMemo(() => lib.shared.map((p) => (
    <Row key={`sh${p.id}`} title={p.name} sub={`${p.role === 'member' ? t('kind.collab') : t('kind.shared')} · ${p.owner.display_name || p.owner.username} · ${t('count.tracks', { n: p.tracks })}`}
      onPress={() => (p.role === 'member' ? nav.navigate('Playlist', { id: p.id, mine: true }) : nav.navigate('Shared', { code: p.share_code, invite: '' }))} />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  )), [lib.shared, C]);

  const showLists = filter === 'all' || filter === 'lists';
  const showAlbums = filter === 'all' || filter === 'albums';
  const showShared = filter === 'all' || filter === 'shared';
  const filteredEmpty = filter === 'lists' ? !lib.playlists.length : filter === 'albums' ? !albums.length : filter === 'shared' ? !lib.shared.length && !savedLists.length : false;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Text accessibilityRole="header" style={s.h1}>{t('lib.title')}</Text>
        <View style={s.icons}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('lib.joinLink')} hitSlop={12} onPress={() => void joinLink()}><Icon name="link-outline" size={25} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('lib.newList')} hitSlop={12} onPress={() => void newList()}><Icon name="add-circle-outline" size={27} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.title')} hitSlop={12} onPress={() => nav.navigate('Settings')}><Icon name="settings-outline" size={24} /></Pressable>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.chips}>
        {([['all', 'lib.all'], ['lists', 'lib.lists'], ['albums', 'lib.albumsF'], ['shared', 'lib.sharedF'], ['offline', 'lib.offlineF']] as [Filter, 'lib.all'][]).map(([f, k]) => <Chip key={f} label={t(k)} on={filter === f} onPress={() => setFilter(f)} />)}
      </ScrollView>
      <ScrollView contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.text} />}>
        {filter === 'offline' ? (
          !cacheEnabled ? <Empty icon="cloud-download-outline" title={t('lib.offlineF')} text={t('lib.offlineOff')} />
          : !offlineTracks.length ? <Empty icon="cloud-download-outline" title={t('lib.offlineF')} text={t('lib.emptyOffline')} />
          : offlineTracks.map((tr, i) => <TrackRow key={tr.id} track={tr} onMore={(x) => openMenu(x)} onPress={() => usePlayer.getState().playList(offlineTracks, i, 'offline')} />)
        ) : null}
        {filter === 'all' ? <Row icon="heart" title={t('lib.liked')} sub={t('count.tracks', { n: lib.likes.length })} onPress={() => nav.navigate('Liked')} /> : null}
        {showLists && lib.playlists.map((p) => (
          <Row key={`p${p.id}`} title={p.name} sub={`${p.shared ? t('share.shared') : t('kind.playlist')} · ${t('count.tracks', { n: p.tracks ?? 0 })}`} onPress={() => nav.navigate('Playlist', { id: p.id, mine: true })} />
        ))}
        {showShared && sharedRows}
        {showShared && savedLists.map((id) => {
          const p = cat.playlists.find((x) => x.id === id);
          return p ? <Row key={`s${id}`} title={p.name} sub={`${t('kind.playlist')} · ${t('count.tracks', { n: p.tracks })}`} onPress={() => nav.navigate('Playlist', { id, mine: false })} /> : null;
        })}
        {showAlbums && albums.map((a) => <Row key={`a${a.id}`} title={a.title} cover={a.cover_url} sub={`${t('kind.album')} · ${a.artist.name}`} onPress={() => nav.navigate('Album', { id: a.id })} />)}
        {lib.loaded && filter !== 'all' && filteredEmpty ? (
          <Empty icon="library-outline" title={t('lib.empty')} text={filter === 'lists' ? t('lib.emptyLists') : filter === 'albums' ? t('lib.emptyAlbums') : t('lib.emptyShared')}
            action={filter === 'lists' ? <Button variant="soft" icon="add" title={t('lib.newList')} onPress={() => void newList()} /> : undefined} />
        ) : null}
        {lib.loaded && filter === 'all' && !lib.playlists.length && !albums.length && !lib.shared.length && !savedLists.length ? (
          <View style={{ padding: 28, alignItems: 'center', gap: 12 }}>
            <Text style={{ color: C.muted, textAlign: 'center', lineHeight: 20 }}>{t('lib.emptyText')}</Text>
            <Button variant="soft" icon="add" title={t('lib.newList')} onPress={() => void newList()} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
