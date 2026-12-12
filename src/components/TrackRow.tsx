import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Cover, Icon } from './ui';
import { artistNames, fmtTime } from '../lib/format';
import { haptic } from '../store/ui';
import { usePlayer } from '../store/player';
import { useColors, useStyles, type Colors } from '../theme';
import type { Track } from '../types';
import { t } from '../lib/i18n';

interface Props { track: Track; onPress: () => void; onMore: (t: Track) => void; index?: number; cover?: boolean; showDuration?: boolean }

const styles = (C: Colors) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16, paddingVertical: 7, minHeight: 62 },
  title: { color: C.text, fontSize: 15.5, fontWeight: '500' as const },
  sub: { color: C.muted, fontSize: 13, flexShrink: 1 },
  e: { color: C.bg, backgroundColor: C.muted, fontSize: 9, fontWeight: '800' as const, paddingHorizontal: 4, borderRadius: 3, overflow: 'hidden' as const },
  num: { width: 48, alignItems: 'center' as const, justifyContent: 'center' as const },
  numText: { color: C.muted, fontSize: 14, fontVariant: ['tabular-nums' as const] },
  dur: { color: C.muted, fontSize: 12.5, fontVariant: ['tabular-nums' as const] },
  more: { padding: 8 },
});

export const TrackRow = memo(function TrackRow({ track, onPress, onMore, index, cover = true, showDuration }: Props) {
  const s = useStyles(styles);
  const C = useColors();
  const active = usePlayer((p) => p.queue[p.index]?.id === track.id);
  const playing = usePlayer((p) => p.playing);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${track.title}, ${artistNames(track)}`} accessibilityHint={t('common.play')}
      onPress={onPress} onLongPress={() => { haptic('select'); onMore(track); }} delayLongPress={350}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
      {cover ? (
        <View>
          <Cover uri={track.cover_url} size={48} />
          {active ? <ActiveBadge playing={playing} /> : null}
        </View>
      ) : (
        <View style={s.num}>{active ? <Icon name={playing ? 'volume-high' : 'volume-low'} size={16} /> : <Text style={s.numText}>{index ?? ''}</Text>}</View>
      )}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[s.title, active && ACTIVE_TEXT]}>{track.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {track.explicit ? <Text style={s.e}>E</Text> : null}
          <Text numberOfLines={1} style={s.sub}>{artistNames(track)}</Text>
        </View>
      </View>
      {showDuration ? <Text style={s.dur}>{fmtTime(track.duration_ms / 1000)}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.more')} hitSlop={10} onPress={() => onMore(track)} style={s.more}>
        <Icon name="ellipsis-horizontal" size={20} color={C.muted} />
      </Pressable>
    </Pressable>
  );
});

const ACTIVE_TEXT = { fontWeight: '700' as const };

function ActiveBadge({ playing }: { playing: boolean }) {
  return (
    <View style={{ position: 'absolute', inset: 0, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={playing ? 'volume-high' : 'volume-low'} size={18} color="#fff" />
    </View>
  );
}
