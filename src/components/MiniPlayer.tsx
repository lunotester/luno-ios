import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Cover, IconButton } from './ui';
import { artistNames } from '../lib/format';
import { t } from '../lib/i18n';
import { navigate } from '../navRef';
import { usePlayer } from '../store/player';
import { useColors, useStyles, type Colors } from '../theme';

const styles = (C: Colors) => ({
  wrap: { backgroundColor: C.card2, marginHorizontal: 8, marginBottom: 6, borderRadius: 14, overflow: 'hidden' as const, borderWidth: 1, borderColor: C.line },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 10, paddingVertical: 8 },
  title: { color: C.text, fontSize: 14.5, fontWeight: '600' as const },
  sub: { color: C.muted, fontSize: 12.5 },
  track: { height: 2, backgroundColor: C.line2 },
  fill: { height: 2, backgroundColor: C.accent },
});

export function MiniPlayer() {
  const C = useColors();
  const s = useStyles(styles);
  const track = usePlayer((p) => p.queue[p.index] ?? null);
  const playing = usePlayer((p) => p.playing);
  const buffering = usePlayer((p) => p.buffering);
  const pct = usePlayer((p) => (p.duration > 0 ? Math.min(1, p.position / p.duration) : 0));
  if (!track) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('player.nowPlaying')}: ${track.title}, ${artistNames(track)}`} onPress={() => navigate('NowPlaying')} style={s.wrap}>
      <View style={s.bar}>
        <Cover uri={track.cover_url} size={42} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={s.title}>{track.title}</Text>
          <Text numberOfLines={1} style={s.sub}>{artistNames(track)}</Text>
        </View>
        {buffering && !playing ? <ActivityIndicator size="small" color={C.muted} /> : null}
        <IconButton name={playing ? 'pause' : 'play'} size={26} label={playing ? t('common.pause') : t('common.play')} onPress={() => usePlayer.getState().toggle()} />
        <IconButton name="play-skip-forward" size={22} label={t('player.next')} onPress={() => usePlayer.getState().next()} />
      </View>
      <View style={s.track}><View style={[s.fill, { width: `${pct * 100}%` }]} /></View>
    </Pressable>
  );
}
