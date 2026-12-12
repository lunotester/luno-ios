// Album / előadó / lista / mix / kedvelt számok / megosztott lista – egyetlen közös nézet
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AlbumCard, Button, Cover, Empty, Icon, Mosaic, RoundButton, Shelf, SkeletonRows } from '../components/ui';
import { PlaylistSheet } from '../components/PlaylistSheet';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { get } from '../lib/api';
import { t } from '../lib/i18n';
import { failToast, joinSharedFlow, leavePlaylistFlow, toggleSavedSharedFlow } from '../lib/share';
import { useCatalog } from '../store/catalog';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { confirmDialog, promptDialog, toast } from '../store/ui';
import { useColors, useStyles, type Colors } from '../theme';
import type { CatAlbum, PlaylistOwner, Track } from '../types';

interface Data {
  title: string; sub: string; cover: string | null; covers?: (string | null)[]; round?: boolean; tracks: Track[]; albums?: CatAlbum[];
  saveKind?: 'album' | 'playlist'; saveId?: number; ownId?: number; editId?: number; collabOwner?: string;
  shared?: { code: string; invite: string; saved: boolean; owner: boolean; member: boolean; inviteValid: boolean; id: number };
}

async function tracksByIds(ids: number[]): Promise<Track[]> {
  const out: Track[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    if (part.length) out.push(...(await get<Track[]>(`/v1/tracks?ids=${part.join(',')}`)));
  }
  return out;
}
const ordered = (ids: number[], tr: Track[]) => { const by = new Map(tr.map((x) => [x.id, x])); return ids.map((id) => by.get(id)).filter(Boolean) as Track[]; };
const totalLabel = (tracks: Track[]) => {
  const min = Math.round(tracks.reduce((a, x) => a + x.duration_ms, 0) / 60000);
  if (!min) return '';
  return min >= 60 ? t('time.hm', { h: Math.floor(min / 60), m: min % 60 }) : t('time.m', { m: min });
};

const styles = (C: Colors) => ({
  back: { paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' as const, minHeight: 40, justifyContent: 'center' as const },
  hero: { alignItems: 'center' as const, paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  title: { color: C.text, fontSize: 24, fontWeight: '800' as const, textAlign: 'center' as const, marginTop: 10 },
  sub: { color: C.muted, fontSize: 14, textAlign: 'center' as const },
  actions: { flexDirection: 'row' as const, gap: 10, marginTop: 14, alignItems: 'center' as const, width: '100%' as const },
  heart: { width: 200, height: 200, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
  notice: { marginTop: 12, width: '100%' as const, padding: 12, borderRadius: 12, backgroundColor: C.card, gap: 10 },
});

export function CollectionScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { params } = useRoute<any>();
  const openMenu = useTrackMenu();
  const lib = useLibrary();
  const cat = useCatalog();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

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
        // /info: a tulajdonos és a közös lista szerkesztői is megnyithatják
        const p = await get<{ id: number; name: string; track_ids: number[]; is_owner: boolean; can_edit: boolean; owner: PlaylistOwner }>(`/v1/me/playlists/${params.id}/info`);
        const tr = ordered(p.track_ids, await tracksByIds(p.track_ids));
        const by = p.owner.display_name || p.owner.username;
        setData({ title: p.name, sub: `${p.is_owner ? '' : `${t('lib.byOwner', { name: by })} · `}${t('count.tracks', { n: tr.length })}`, cover: tr.find((x) => x.cover_url)?.cover_url ?? null, covers: tr.slice(0, 40).map((x) => x.cover_url), tracks: tr,
          ownId: p.is_owner ? p.id : undefined, editId: p.can_edit ? p.id : undefined });
      } else if (k === 'playlist') {
        const p = await get<{ id: number; name: string; tracks: Track[] }>(`/v1/playlists/${params.id}?limit=500`);
        setData({ title: p.name, sub: t('count.tracks', { n: p.tracks.length }), cover: p.tracks.find((x) => x.cover_url)?.cover_url ?? null, covers: p.tracks.slice(0, 40).map((x) => x.cover_url), tracks: p.tracks, saveKind: 'playlist', saveId: p.id });
      } else if (k === 'shared') {
        const p = await get<{ id: number; code: string; name: string; owner: PlaylistOwner; total: number; collab: boolean; invite_valid: boolean; track_ids: number[]; viewer: { owner: boolean; saved: boolean; member: boolean } | null }>(
          `/v1/shared/${params.code}${params.invite ? `?invite=${params.invite}` : ''}`);
        const by = p.owner.display_name || p.owner.username;
        if (p.viewer?.owner) { nav.replace('Playlist', { id: p.id, mine: true }); return; }
        // a megosztott lista kimenete csak címet / előadót ad: a lejátszáshoz a teljes számadatok kellenek
        const full = ordered(p.track_ids, await tracksByIds(p.track_ids));
        setData({
          title: p.name, sub: `${t('lib.byOwner', { name: by })} · ${t('count.tracks', { n: p.total })}`, cover: full.find((x) => x.cover_url)?.cover_url ?? null, covers: full.slice(0, 40).map((x) => x.cover_url), tracks: full,
          shared: { code: p.code, invite: params.invite || '', saved: !!p.viewer?.saved, owner: !!p.viewer?.owner, member: !!p.viewer?.member, inviteValid: p.invite_valid, id: p.id },
        });
      } else if (k === 'mix') {
        const m = cat.mixes.find((x) => x.n === params.n);
        if (!m) { setError(true); return; }
        setData({ title: t('home.mix', { n: m.n }), sub: m.artists.join(', '), cover: m.cover, tracks: m.tracks });
      } else if (k === 'liked') {
        const tr = ordered(lib.likes.slice(0, 500), await tracksByIds(lib.likes.slice(0, 500)));
        setData({ title: t('lib.liked'), sub: t('count.tracks', { n: lib.likes.length }), cover: null, tracks: tr });
      }
    } catch { setError(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.kind, params.id, params.n, params.mine, params.code, params.invite]);
  useEffect(() => { void load(); }, [load]);

  // kedvelések nézetben a kedvelés visszavonása azonnal kikerül a listából
  const tracks = params.kind === 'liked' && data ? data.tracks.filter((x) => lib.likedSet.has(x.id)) : data?.tracks ?? [];
  const play = (i: number, shuffleOn?: boolean) => data && usePlayer.getState().playList(tracks, i, data.title, shuffleOn);
  const confirmDelete = async () => {
    if (!data?.ownId) return;
    if (!(await confirmDialog({ title: t('pl.delete'), text: t('pl.deleteText', { name: data.title }), ok: t('common.delete'), danger: true }))) return;
    try { await lib.deletePlaylist(data.ownId); toast(t('pl.deleted'), 'ok'); nav.goBack(); } catch (e) { failToast(e); }
  };
  const doRename = async () => {
    if (!data?.ownId) return;
    const name = await promptDialog({ title: t('pl.rename'), ok: t('common.save'), value: data.title, placeholder: t('lib.name'), max: 100 });
    if (!name || name === data.title) return;
    try { await lib.renamePlaylist(data.ownId, name); setData({ ...data, title: name }); toast(t('pl.renamed'), 'ok'); } catch (e) { failToast(e); }
  };
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const saved = data?.saveKind && data.saveId ? lib.isSaved(data.saveKind, data.saveId) : false;
  const sh = data?.shared;

  const header = data ? (
    <View>
      <View style={s.hero}>
        {params.kind === 'liked' ? <View style={s.heart}><Icon name="heart" size={64} color={C.bg} /></View> : data.covers ? <Mosaic uris={data.covers} size={200} label={data.title} /> : <Cover uri={data.cover} size={200} round={data.round} label={data.title} />}
        <Text accessibilityRole="header" style={s.title}>{data.title}</Text>
        <Text style={s.sub}>{[data.sub, totalLabel(tracks)].filter(Boolean).join(' · ')}</Text>
        <View style={s.actions}>
          <Button title={t('common.play')} icon="play" onPress={() => play(0, false)} disabled={!tracks.length} style={{ flex: 1 }} />
          <Button title={t('common.shuffle')} icon="shuffle" variant="soft" onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} disabled={!tracks.length} style={{ flex: 1 }} />
        </View>
        {sh && !sh.owner && !(sh.invite && sh.inviteValid && !sh.member) ? (
          sh.member ? null : (
            <Button style={{ width: '100%', marginTop: 4 }} variant={sh.saved ? 'soft' : 'accent'} icon={sh.saved ? 'checkmark' : 'bookmark-outline'}
              title={sh.saved ? t('common.saved') : t('lib.saveToLibrary')}
              onPress={() => void toggleSavedSharedFlow(sh.code, sh.saved).then((v) => setData({ ...data, shared: { ...sh, saved: v } }))} />
          )
        ) : null}
        <View style={[s.actions, { marginTop: 4, justifyContent: 'center' }]}>
          {data.saveKind && data.saveId ? (
            <RoundButton icon={saved ? 'bookmark' : 'bookmark-outline'} active={saved} label={saved ? t('common.saved') : t('common.save')}
              onPress={() => void lib.toggleSave(data.saveKind!, data.saveId!).then(() => toast(t(saved ? 'lib.unsaved' : 'lib.saved'), 'ok')).catch(failToast)} />
          ) : null}
          {data.ownId ? <RoundButton icon="share-outline" label={t('share.title')} onPress={() => setShareOpen(true)} /> : null}
          {data.ownId ? <RoundButton icon="create-outline" label={t('pl.rename')} onPress={() => void doRename()} /> : null}
          {data.ownId ? <RoundButton icon="trash-outline" danger label={t('pl.delete')} onPress={() => void confirmDelete()} /> : null}
          {sh?.member ? <RoundButton icon="exit-outline" danger label={t('share.leave')} onPress={() => void leavePlaylistFlow(sh.id, data.title).then((ok) => { if (ok) nav.goBack(); })} /> : null}
        </View>
        {sh && sh.invite && sh.inviteValid && !sh.member ? (
          <View style={s.notice}>
            <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>{t('share.collab')}</Text>
            <Button title={t('share.join')} icon="people-outline" onPress={() => void joinSharedFlow(sh.code, sh.invite).then((id) => { if (id) nav.replace('Playlist', { id, mine: true }); })} />
          </View>
        ) : null}
      </View>
      {data.albums && data.albums.length > 0 ? <View style={{ marginTop: 8 }}><Shelf title={t('home.albums')} data={data.albums} render={(a) => <AlbumCard album={a} width={128} onPress={() => nav.push('Album', { id: a.id })} />} /></View> : null}
    </View>
  ) : null;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => nav.goBack()} hitSlop={12} style={s.back}><Icon name="chevron-back" size={28} /></Pressable>
      {error ? <Empty icon="cloud-offline-outline" title={t('home.error')} text={t('home.error.text')} action={<Button variant="soft" title={t('common.retry')} onPress={() => void load()} />} /> : !data ? (
        <SkeletonRows n={8} />
      ) : (
        <FlatList data={tracks} keyExtractor={(x, i) => `${x.id}-${i}`} ListHeaderComponent={header ?? undefined} contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.text} />}
          ListEmptyComponent={<Text style={{ color: C.muted, textAlign: 'center', padding: 30 }}>{t('lib.empty')}</Text>}
          renderItem={({ item, index }) => (
            <TrackRow track={item} cover={params.kind !== 'album'} index={item.track_no ?? index + 1} showDuration={params.kind === 'album'}
              onMore={(tr) => openMenu(tr, data.editId ? { playlistId: data.editId, onRemoved: () => void load() } : undefined)}
              onPress={() => play(index, false)} />
          )} />
      )}
      {data?.ownId ? <PlaylistSheet visible={shareOpen} onClose={() => setShareOpen(false)} playlistId={data.ownId} name={data.title} /> : null}
    </SafeAreaView>
  );
}
