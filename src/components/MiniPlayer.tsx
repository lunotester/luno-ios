import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Cover, Icon, IconButton } from './ui';
import { artistNames } from '../lib/format';
import { navigate } from '../navRef';
import { usePlayer } from '../store/player';
import { C } from '../theme';

export function MiniPlayer() {
  const track = usePlayer((p) => p.queue[p.index] ?? null);
  const playing = usePlayer((p) => p.playing);
  const buffering = usePlayer((p) => p.buffering);
  const pct = usePlayer((p) => (p.duration > 0 ? Math.min(1, p.position / p.duration) : 0));
  if (!track) return null;
  return (
    <Pressable onPress={() => navigate('NowPlaying')} style={s.wrap}>
      <View style={s.bar}>
        <Cover uri={track.cover_url} size={42} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={s.title}>{track.title}</Text>
          <Text numberOfLines={1} style={s.sub}>{artistNames(track)}</Text>
        </View>
        {buffering && !playing ? <Icon name="ellipsis-horizontal" size={22} color={C.muted} /> : null}
        <IconButton name={playing ? 'pause' : 'play'} size={26} onPress={() => usePlayer.getState().toggle()} />
        <IconButton name="play-skip-forward" size={22} onPress={() => usePlayer.getState().next()} />
      </View>
      <View style={s.track}><View style={[s.fill, { width: `${pct * 100}%` }]} /></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: C.card2, marginHorizontal: 8, marginBottom: 6, borderRadius: 14, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 8 },
  title: { color: C.text, fontSize: 14.5, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 12.5 },
  track: { height: 2, backgroundColor: C.line2 },
  fill: { height: 2, backgroundColor: C.accent },
});
