import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Cover, Icon } from './ui';
import { artistNames } from '../lib/format';
import { usePlayer } from '../store/player';
import { C } from '../theme';
import type { Track } from '../types';

interface Props { track: Track; onPress: () => void; onMore: (t: Track) => void; index?: number; cover?: boolean }

export const TrackRow = memo(function TrackRow({ track, onPress, onMore, index, cover = true }: Props) {
  const active = usePlayer((p) => p.queue[p.index]?.id === track.id);
  const playing = usePlayer((p) => p.playing);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.hover }]}>
      {cover ? <Cover uri={track.cover_url} size={48} /> : (
        <View style={s.num}>{active ? <Icon name={playing ? 'volume-high' : 'volume-low'} size={16} /> : <Text style={s.numText}>{index ?? ''}</Text>}</View>
      )}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[s.title, active && { color: C.ok }]}>{track.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {track.explicit ? <Text style={s.e}>E</Text> : null}
          <Text numberOfLines={1} style={s.sub}>{artistNames(track)}</Text>
        </View>
      </View>
      <Pressable hitSlop={12} onPress={() => onMore(track)} style={{ padding: 6 }}>
        <Icon name="ellipsis-horizontal" size={20} color={C.muted} />
      </Pressable>
    </Pressable>
  );
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 7 },
  title: { color: C.text, fontSize: 15.5, fontWeight: '500' },
  sub: { color: C.muted, fontSize: 13, flexShrink: 1 },
  e: { color: C.bg, backgroundColor: C.muted, fontSize: 9, fontWeight: '800', paddingHorizontal: 4, borderRadius: 3, overflow: 'hidden' },
  num: { width: 48, alignItems: 'center', justifyContent: 'center' },
  numText: { color: C.muted, fontSize: 14, fontVariant: ['tabular-nums'] },
});
