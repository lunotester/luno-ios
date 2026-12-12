// Teljes képernyős lejátszó: borító, vezérlők, szavanként szinkronizált dalszöveg, sor, alvás-időzítő
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, LayoutChangeEvent, PanResponder, Pressable, ScrollView, Text, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import { Cover, Icon, IconButton, Row, Sheet } from '../components/ui';
import { TrackRow } from '../components/TrackRow';
import { useTrackMenu } from '../components/TrackMenu';
import { abs } from '../lib/api';
import { artistNames, fmtTime } from '../lib/format';
import { t } from '../lib/i18n';
import { currentLine, getLyrics, type Lyrics } from '../lib/lyrics';
import { failToast } from '../lib/share';
import { useLibrary } from '../store/library';
import { usePlayer } from '../store/player';
import { haptic } from '../store/ui';
import { useColors, useStyles, type Colors } from '../theme';
import type { Track } from '../types';

type View_ = 'cover' | 'lyrics' | 'queue';

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingHorizontal: 14, paddingVertical: 6 },
  ctxLabel: { color: C.muted, fontSize: 13, fontWeight: '600' as const },
  panel: { paddingHorizontal: 24, paddingBottom: 8, gap: 10 },
  title: { color: C.text, fontSize: 22, fontWeight: '800' as const },
  artist: { color: C.muted, fontSize: 16, marginTop: 2 },
  seek: { height: 36, justifyContent: 'center' as const },
  seekTrack: { height: 4, borderRadius: 2, backgroundColor: C.card3, overflow: 'hidden' as const },
  seekFill: { height: 4, backgroundColor: C.text },
  knob: { position: 'absolute' as const, top: 11, width: 14, height: 14, borderRadius: 7, backgroundColor: C.text },
  time: { color: C.muted, fontSize: 12, fontVariant: ['tabular-nums' as const] },
  controls: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  play: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
  tabs: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 8, marginTop: 2 },
  tab: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  lyMuted: { color: C.muted, textAlign: 'center' as const, marginTop: 60, fontSize: 15 },
  lyLine: { fontSize: 26, fontWeight: '800' as const, lineHeight: 34 },
  qHead: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 16, paddingVertical: 10 },
  qTitle: { color: C.text, fontSize: 20, fontWeight: '700' as const },
});

function SeekBar() {
  const s = useStyles(styles);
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
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => setDrag(Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current))),
    onPanResponderMove: (e) => setDrag(Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current))),
    onPanResponderRelease: (e) => {
      const r = Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current));
      usePlayer.getState().seek(r * dur.current);
      haptic('select');
      setDrag(null);
    },
    onPanResponderTerminate: () => setDrag(null),
  }), []);
  const ratio = drag ?? (duration > 0 ? Math.min(1, position / duration) : 0);
  const shown = drag !== null ? drag * duration : position;
  return (
    <View>
      <View accessibilityRole="adjustable" accessibilityLabel={t('player.position')} accessibilityValue={{ text: `${fmtTime(shown)} / ${fmtTime(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => usePlayer.getState().seek(position + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}
        style={s.seek} onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width || 1; setW(width.current); }} {...pan.panHandlers}>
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
  const C = useColors();
  const s = useStyles(styles);
  const [lyr, setLyr] = useState<Lyrics | null | undefined>(undefined);
  const position = usePlayer((p) => p.position);
  const list = useRef<ScrollViewInstance>(null);
  const ys = useRef<number[]>([]);
  const lastLine = useRef(-1);
  const { height } = useWindowDimensions();
  const dim = C.dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
  const mid = C.dark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';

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
                {l.words.map((w, j) => <Text key={j} style={{ color: position >= w.t ? C.text : dim }}>{w.w}{j < l.words.length - 1 ? ' ' : ''}</Text>)}
              </Text>
            ) : (
              <Text style={[s.lyLine, { color: lyr.sync === 'plain' ? C.text : active ? C.text : past ? mid : dim, fontSize: lyr.sync === 'plain' ? 19 : 26 }]}>{l.text}</Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function NowPlayingScreen() {
  const C = useColors();
  const s = useStyles(styles);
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
  const sleep = usePlayer((p) => p.sleep);
  const liked = useLibrary((l) => (track ? l.likedSet.has(track.id) : false));
  const [mode, setMode] = useState<View_>('cover');
  const [sleepOpen, setSleepOpen] = useState(false);
  const { width } = useWindowDimensions();
  const art = Math.min(width - 56, 380);
  const P = usePlayer.getState;
  const bg = abs(track?.cover_url);

  useEffect(() => { if (!track) nav.goBack(); }, [track, nav]);
  if (!track) return null;

  const repeatLabel = repeat === 'off' ? t('player.repeat.off') : repeat === 'all' ? t('player.repeat.all') : t('player.repeat.one');
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {bg ? <Image source={{ uri: bg }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: C.dark ? 0.32 : 0.2 }} blurRadius={60} contentFit="cover" /> : null}
      <SafeAreaView style={{ flex: 1 }}>
        <View style={s.top}>
          <IconButton name="chevron-down" size={30} label={t('common.close')} onPress={() => nav.goBack()} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.ctxLabel}>{t('player.playlist')}</Text>
            <Text numberOfLines={1} style={[s.ctxLabel, { color: C.text }]}>{ctx || 'Luno'}</Text>
          </View>
          <IconButton name="ellipsis-horizontal" size={24} label={t('common.more')} onPress={() => openMenu(track)} />
        </View>

        <View style={{ flex: 1 }}>
          {mode === 'cover' && (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ transform: [{ scale: playing ? 1 : 0.9 }], shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } }}>
                <Cover uri={track.cover_url} size={art} style={{ borderRadius: 14 }} />
              </View>
            </View>
          )}
          {mode === 'lyrics' && <LyricsView track={track} />}
          {mode === 'queue' && (
            <FlatList data={queue} keyExtractor={(x, i) => `${x.id}-${i}`} initialScrollIndex={Math.max(0, Math.min(index, queue.length - 1))}
              getItemLayout={(_, i) => ({ length: 62, offset: 62 * i, index: i })}
              renderItem={({ item, index: i }) => <TrackRow track={item} onMore={(tr) => openMenu(tr)} onPress={() => P().playAt(i)} />}
              ListEmptyComponent={<Text style={s.lyMuted}>{t('player.queueEmpty')}</Text>}
              ListHeaderComponent={(
                <View style={s.qHead}>
                  <Text style={s.qTitle}>{t('player.queue')} · {queue.length}</Text>
                  {index < queue.length - 1 ? <Pressable accessibilityRole="button" onPress={() => P().clearUpcoming()} hitSlop={10}><Text style={{ color: C.muted, fontWeight: '600' }}>{t('player.clearQueue')}</Text></Pressable> : null}
                </View>
              )} />
          )}
        </View>

        <View style={s.panel}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={s.title}>{track.title}</Text>
              <Text numberOfLines={1} style={s.artist}>{artistNames(track)}</Text>
            </View>
            <IconButton name={liked ? 'heart' : 'heart-outline'} size={28} color={liked ? C.bad : C.text} label={liked ? t('track.unlike') : t('track.like')}
              onPress={() => { haptic('ok'); void useLibrary.getState().toggleLike(track.id).catch(failToast); }} />
          </View>
          <SeekBar />
          <View style={s.controls}>
            <IconButton name="shuffle" size={24} color={shuffleOn ? C.ok : C.muted} label={t('common.shuffle')} onPress={() => { haptic('select'); P().toggleShuffle(); }} />
            <IconButton name="play-skip-back" size={34} label={t('player.prev')} onPress={() => P().prev()} />
            <Pressable accessibilityRole="button" accessibilityLabel={playing ? t('common.pause') : t('common.play')} onPress={() => { haptic('tap'); P().toggle(); }} style={s.play}>
              {buffering && !playing ? <Icon name="ellipsis-horizontal" size={30} color={C.accentInk} /> : <Icon name={playing ? 'pause' : 'play'} size={34} color={C.accentInk} />}
            </Pressable>
            <IconButton name="play-skip-forward" size={34} label={t('player.next')} onPress={() => P().next()} />
            <View>
              <IconButton name="repeat" size={24} color={repeat === 'off' ? C.muted : C.ok} label={repeatLabel} onPress={() => { haptic('select'); P().cycleRepeat(); }} />
              {repeat === 'one' ? <Text style={{ position: 'absolute', top: 6, right: 7, color: C.ok, fontSize: 9, fontWeight: '900' }}>1</Text> : null}
            </View>
          </View>
          <View style={s.tabs}>
            {(['cover', 'lyrics', 'queue'] as View_[]).map((m) => (
              <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { haptic('select'); setMode(m); }} style={[s.tab, mode === m && { backgroundColor: C.card3 }]}>
                <Icon name={m === 'cover' ? 'disc-outline' : m === 'lyrics' ? 'text' : 'list'} size={18} color={mode === m ? C.text : C.muted} />
                <Text style={{ color: mode === m ? C.text : C.muted, fontSize: 13, fontWeight: '600' }}>{m === 'cover' ? 'Luno' : m === 'lyrics' ? t('player.lyrics') : t('player.queue')}</Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel={t('player.sleep')} onPress={() => setSleepOpen(true)} style={[s.tab, sleep.mode !== 'off' && { backgroundColor: C.card3 }]}>
              <Icon name="moon-outline" size={18} color={sleep.mode !== 'off' ? C.text : C.muted} />
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <Sheet visible={sleepOpen} onClose={() => setSleepOpen(false)} title={t('player.sleep')}>
        <Row label={t('sleep.off')} icon="close-circle-outline" onPress={() => { P().setSleep(null); setSleepOpen(false); }} />
        {[15, 30, 45, 60].map((m) => <Row key={m} icon="time-outline" label={t('sleep.min', { n: m })} onPress={() => { P().setSleep(m); setSleepOpen(false); }} />)}
        <Row icon="musical-note-outline" label={t('sleep.endTrack')} onPress={() => { P().setSleep('track'); setSleepOpen(false); }} />
      </Sheet>
    </View>
  );
}
