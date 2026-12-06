// Alap UI elemek: borító, gomb, szekció, kártyák
import { memo, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { abs } from '../lib/api';
import { C, R } from '../theme';
import type { CatAlbum, CatArtist } from '../types';

export type IconName = keyof typeof Ionicons.glyphMap;
export const Icon = ({ name, size = 22, color = C.text }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

export const Cover = memo(function Cover({ uri, size, round, style, label }: { uri?: string | null; size: number; round?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const src = abs(uri);
  return (
    <View style={[{ width: size, height: size, borderRadius: round ? size / 2 : Math.max(6, size / 14), backgroundColor: C.card2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      {src ? <Image source={{ uri: src }} style={{ width: size, height: size }} contentFit="cover" transition={150} recyclingKey={src} /> : (
        <Text style={{ color: C.faint, fontSize: size / 3, fontWeight: '600' }}>{label ? label.slice(0, 2).toUpperCase() : '♪'}</Text>
      )}
    </View>
  );
});

export function Button({ title, onPress, icon, variant = 'accent', disabled, loading, style }: {
  title?: string; onPress: () => void; icon?: IconName; variant?: 'accent' | 'soft' | 'ghost'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'accent' ? C.accent : variant === 'soft' ? C.card3 : 'transparent';
  const fg = variant === 'accent' ? C.accentInk : C.text;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1, borderWidth: variant === 'ghost' ? 1 : 0, borderColor: C.line2 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <Icon name={icon} size={18} color={fg} /> : null}
        {title ? <Text style={[s.btnText, { color: fg }]}>{title}</Text> : null}
      </>}
    </Pressable>
  );
}

export const IconButton = ({ name, onPress, size = 24, color = C.text, disabled, hitSlop = 10 }: { name: IconName; onPress: () => void; size?: number; color?: string; disabled?: boolean; hitSlop?: number }) => (
  <Pressable onPress={onPress} disabled={disabled} hitSlop={hitSlop} style={({ pressed }) => ({ opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}>
    <Ionicons name={name} size={size} color={color} />
  </Pressable>
);

export function Shelf<T>({ title, data, render }: { title: string; data: T[]; render: (item: T) => ReactNode }) {
  if (!data.length) return null;
  return (
    <View style={{ marginBottom: 26 }}>
      <Text style={s.shelfTitle}>{title}</Text>
      <FlatList horizontal data={data} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
        keyExtractor={(_, i) => String(i)} renderItem={({ item }) => <>{render(item)}</>} />
    </View>
  );
}

export const AlbumCard = memo(function AlbumCard({ album, onPress, width = 140 }: { album: CatAlbum; onPress: () => void; width?: number }) {
  return (
    <Pressable onPress={onPress} style={{ width }}>
      <Cover uri={album.cover_url} size={width} />
      <Text numberOfLines={1} style={s.cardTitle}>{album.title}</Text>
      <Text numberOfLines={1} style={s.cardSub}>{album.artist.name}{album.year ? ` · ${album.year}` : ''}</Text>
    </Pressable>
  );
});

export const ArtistCard = memo(function ArtistCard({ artist, onPress, width = 120 }: { artist: CatArtist; onPress: () => void; width?: number }) {
  return (
    <Pressable onPress={onPress} style={{ width, alignItems: 'center' }}>
      <Cover uri={artist.image_url} size={width} round label={artist.name} />
      <Text numberOfLines={1} style={[s.cardTitle, { textAlign: 'center' }]}>{artist.name}</Text>
    </Pressable>
  );
});

export const Center = ({ children }: { children: ReactNode }) => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>{children}</View>;
export const Empty = ({ title, text, action }: { title: string; text?: string; action?: ReactNode }) => (
  <Center>
    <Text style={{ color: C.text, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>{title}</Text>
    {text ? <Text style={{ color: C.muted, textAlign: 'center' }}>{text}</Text> : null}
    {action}
  </Center>
);

const s = StyleSheet.create({
  btn: { height: 48, paddingHorizontal: 20, borderRadius: R.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 16, fontWeight: '600' },
  shelfTitle: { color: C.text, fontSize: 20, fontWeight: '700', paddingHorizontal: 16, marginBottom: 12 },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '600', marginTop: 8 },
  cardSub: { color: C.muted, fontSize: 12.5, marginTop: 2 },
});
