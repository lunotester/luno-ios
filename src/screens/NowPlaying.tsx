// Teljes képernyős lejátszó: borító, vezérlők, szavanként szinkronizált dalszöveg, sor
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, LayoutChangeEvent, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Cover, Icon, IconButton } from '../components/ui';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { artistNames, fmtTime } from '../lib/format';
import { t } from '../lib/i18n';
import { currentLine, getLyrics, type Lyrics } from '../lib/lyrics';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { C } from '../theme';
import type { Track } from '../types';

type View_ = 'cover' | 'lyrics' | 'queue';

function SeekBar() {
  const position = usePlayer((p) => p.position);
  const duration = usePlayer((p) => p.duration);
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const dur = useRef(duration);
  const width = useRef(1);
  dur.current = duration;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => setDrag(Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current))),
    onPanResponderMove: (e) => setDrag(Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current))),
    onPanResponderRelease: (e) => {
      const r = Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current));
      usePlayer.getState().seek(r * dur.current);
      setDrag(null);
    },
    onPanResponderTerminate: () => setDrag(null),
  }), []);
  const ratio = drag ?? (duration > 0 ? Math.min(1, position / duration) : 0);
  const shown = drag !== null ? drag * duration : position;
  return (
    <View>
      <View style={s.seek} onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width || 1; setW(width.current); }} {...pan.panHandlers}>
        <View style={s.seekTrack}><View style={[s.seekFill, { width: ratio * w }]} /></View>
        <View style={[s.knob, { left: ratio * w - 7 }]} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={s.time}>{fmtTime(shown)}</Text>
        <Text style={s.time}>-{fmtTime(Math.max(0, duration - shown))}</Text>
      </View>
    </View>
  );
}

function LyricsView({ track }: { track: Track }) {
  const [lyr, setLyr] = useState<Lyrics | null | undefined>(undefined);
  const position = usePlayer((p) => p.position);
  const list = useRef<ScrollViewInstance>(null);
  const ys = useRef<number[]>([]);
  const lastLine = useRef(-1);
  const { height } = useWindowDimensions();

  useEffect(() => { let alive = true; setLyr(undefined); lastLine.current = -1; ys.current = []; void getLyrics(track.id).then((l) => { if (alive) setLyr(l); }); return () => { alive = false; }; }, [track.id]);
  const cur = lyr && lyr.sync !== 'plain' ? currentLine(lyr.lines, position) : -1;
  useEffect(() => {
    if (cur >= 0 && cur !== lastLine.current && ys.current[cur] !== undefined) {
      lastLine.current = cur;
      list.current?.scrollTo({ y: Math.max(0, ys.current[cur] - height * 0.22), animated: true });
    }
  }, [cur, height]);

  if (lyr === undefined) return <Text style={s.lyMuted}>…</Text>;
  if (!lyr) return <Text style={s.lyMuted}>{t('player.noLyrics')}</Text>;
  return (
    <ScrollView ref={list} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 40, paddingHorizontal: 22 }}>
      {lyr.lines.map((l, i) => {
        const active = lyr.sync !== 'plain' && i === cur;
        const past = lyr.sync !== 'plain' && i < cur;
        return (
          <Pressable key={i} disabled={lyr.sync === 'plain'} onLayout={(e) => { ys.current[i] = e.nativeEvent.layout.y; }}
            onPress={() => usePlayer.getState().seek(l.t)} style={{ paddingVertical: 8 }}>
            {lyr.sync === 'word' && active ? (
              <Text style={s.lyLine}>
                {l.words.map((w, j) => <Text key={j} style={{ color: position >= w.t ? C.text : 'rgba(255,255,255,0.35)' }}>{w.w}{j < l.words.length - 1 ? ' ' : ''}</Text>)}
              </Text>
            ) : (
              <Text style={[s.lyLine, { color: lyr.sync === 'plain' ? 'rgba(255,255,255,0.85)' : active ? C.text : past ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.35)', fontSize: lyr.sync === 'plain' ? 19 : 26 }]}>{l.text}</Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function NowPlayingScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const openMenu = useTrackMenu();
  const track = usePlayer((p) => p.queue[p.index] ?? null);
  const playing = usePlayer((p) => p.playing);
  const buffering = usePlayer((p) => p.buffering);
  const shuffleOn = usePlayer((p) => p.shuffle);
  const repeat = usePlayer((p) => p.repeat);
  const queue = usePlayer((p) => p.queue);
  const index = usePlayer((p) => p.index);
  const ctx = usePlayer((p) => p.ctx);
  const liked = useLibrary((l) => (track ? l.likedSet.has(track.id) : false));
  const [mode, setMode] = useState<View_>('cover');
  const { width } = useWindowDimensions();
  const art = Math.min(width - 56, 380);
  const P = usePlayer.getState;

  useEffect(() => { if (!track) nav.goBack(); }, [track, nav]);
  if (!track) return null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <IconButton name="chevron-down" size={30} onPress={() => nav.goBack()} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.ctxLabel}>{ctx ? ctx : 'Luno'}</Text>
        </View>
        <IconButton name="ellipsis-horizontal" size={24} onPress={() => openMenu(track)} />
      </View>

      <View style={{ flex: 1 }}>
        {mode === 'cover' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Cover uri={track.cover_url} size={art} style={{ borderRadius: 14 }} />
          </View>
        )}
        {mode === 'lyrics' && <LyricsView track={track} />}
        {mode === 'queue' && (
          <FlatList data={queue} keyExtractor={(x, i) => `${x.id}-${i}`} initialScrollIndex={Math.max(0, Math.min(index, queue.length - 1))}
            getItemLayout={(_, i) => ({ length: 62, offset: 62 * i, index: i })}
            renderItem={({ item, index: i }) => <TrackRow track={item} onMore={openMenu} onPress={() => P().playAt(i)} />}
            ListHeaderComponent={<Text style={s.qTitle}>{t('player.queue')}</Text>} />
        )}
      </View>

      <View style={s.panel}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={s.title}>{track.title}</Text>
            <Text numberOfLines={1} style={s.artist}>{artistNames(track)}</Text>
          </View>
          <IconButton name={liked ? 'heart' : 'heart-outline'} size={28} color={liked ? C.bad : C.text} onPress={() => { void Haptics.selectionAsync(); void useLibrary.getState().toggleLike(track.id).catch(() => {}); }} />
        </View>
        <SeekBar />
        <View style={s.controls}>
          <IconButton name="shuffle" size={24} color={shuffleOn ? C.ok : C.muted} onPress={() => P().toggleShuffle()} />
          <IconButton name="play-skip-back" size={34} onPress={() => P().prev()} />
          <Pressable onPress={() => P().toggle()} style={s.play}>
            <Icon name={playing ? 'pause' : 'play'} size={34} color={C.accentInk} />
          </Pressable>
          <IconButton name="play-skip-forward" size={34} onPress={() => P().next()} />
          <IconButton name={repeat === 'one' ? 'repeat' : 'repeat'} size={24} color={repeat === 'off' ? C.muted : C.ok} onPress={() => P().cycleRepeat()} />
        </View>
        {buffering && !playing ? <Text style={[s.time, { textAlign: 'center' }]}>…</Text> : null}
        <View style={s.tabs}>
          {(['cover', 'lyrics', 'queue'] as View_[]).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.tab, mode === m && { backgroundColor: C.card3 }]}>
              <Icon name={m === 'cover' ? 'disc-outline' : m === 'lyrics' ? 'text' : 'list'} size={18} color={mode === m ? C.text : C.muted} />
              <Text style={{ color: mode === m ? C.text : C.muted, fontSize: 13, fontWeight: '600' }}>{m === 'cover' ? 'Luno' : m === 'lyrics' ? t('player.lyrics') : t('player.queue')}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 6 },
  ctxLabel: { color: C.muted, fontSize: 13, fontWeight: '600' },
  panel: { paddingHorizontal: 24, paddingBottom: 8, gap: 12 },
  title: { color: C.text, fontSize: 22, fontWeight: '800' },
  artist: { color: C.muted, fontSize: 16, marginTop: 2 },
  seek: { height: 28, justifyContent: 'center' },
  seekTrack: { height: 4, borderRadius: 2, backgroundColor: C.card3, overflow: 'hidden' },
  seekFill: { height: 4, backgroundColor: C.text },
  knob: { position: 'absolute', top: 7, width: 14, height: 14, borderRadius: 7, backgroundColor: C.text },
  time: { color: C.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  play: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 2 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  lyMuted: { color: C.muted, textAlign: 'center', marginTop: 60, fontSize: 15 },
  lyLine: { fontSize: 26, fontWeight: '800', lineHeight: 34 },
  qTitle: { color: C.text, fontSize: 20, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 10 },
});
