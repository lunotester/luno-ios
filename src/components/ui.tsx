// Alap UI elemek: borító, gombok, szekciók, kártyák, szegmentált választó, alsó lap, betöltés-vázak
import { memo, useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, FlatList, Modal, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { abs } from '../lib/api';
import { haptic } from '../store/ui';
import { R, useColors, useStyles, type Colors } from '../theme';
import type { CatAlbum, CatArtist } from '../types';
import { t } from '../lib/i18n';

export type IconName = keyof typeof Ionicons.glyphMap;
export const Icon = ({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) => {
  const C = useColors();
  return <Ionicons name={name} size={size} color={color ?? C.text} />;
};

export const Cover = memo(function Cover({ uri, size, round, style, label }: { uri?: string | null; size: number; round?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const C = useColors();
  const src = abs(uri);
  return (
    <View style={[{ width: size, height: size, borderRadius: round ? size / 2 : Math.max(6, size / 14), backgroundColor: C.card2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      {src ? <Image source={{ uri: src }} style={{ width: size, height: size }} contentFit="cover" transition={150} recyclingKey={src} /> : (
        <Text style={{ color: C.faint, fontSize: size / 3, fontWeight: '600' }}>{label ? label.slice(0, 2).toUpperCase() : '♪'}</Text>
      )}
    </View>
  );
});

// Lista-borító: 1 borító egyben, 2+ borító 2x2-es mozaikban (ugyanúgy, mint a megosztási link előnézeti képe)
export function Mosaic({ uris, size, label }: { uris: (string | null | undefined)[]; size: number; label?: string }) {
  const list = Array.from(new Set(uris.filter(Boolean) as string[])).slice(0, 4);
  if (list.length < 2) return <Cover uri={list[0]} size={size} label={label} />;
  const half = size / 2;
  const four = [0, 1, 2, 3].map((i) => list[i % list.length]);
  return (
    <View style={{ width: size, height: size, borderRadius: Math.max(6, size / 14), overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap' }}>
      {four.map((u, i) => <Cover key={i} uri={u} size={half} style={{ borderRadius: 0 }} />)}
    </View>
  );
}

export const Avatar = ({ uri, name, size = 40 }: { uri?: string | null; name?: string; size?: number }) => <Cover uri={uri} size={size} round label={name} />;

const btnStyles = (C: Colors) => ({
  btn: { height: 48, paddingHorizontal: 20, borderRadius: R.md, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  btnText: { fontSize: 16, fontWeight: '600' as const },
  line: { borderColor: C.line2 },
});
export function Button({ title, onPress, icon, variant = 'accent', disabled, loading, style, danger }: {
  title?: string; onPress: () => void; icon?: IconName; variant?: 'accent' | 'soft' | 'ghost'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; danger?: boolean;
}) {
  const C = useColors();
  const s = useStyles(btnStyles);
  const bg = danger ? C.bad : variant === 'accent' ? C.accent : variant === 'soft' ? C.card3 : 'transparent';
  const fg = danger ? '#fff' : variant === 'accent' ? C.accentInk : C.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!(disabled || loading) }}
      onPress={() => { haptic('tap'); onPress(); }} disabled={disabled || loading}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1, borderWidth: variant === 'ghost' ? 1 : 0 }, variant === 'ghost' && s.line, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <Icon name={icon} size={18} color={fg} /> : null}
        {title ? <Text style={[s.btnText, { color: fg }]}>{title}</Text> : null}
      </>}
    </Pressable>
  );
}

export const IconButton = ({ name, onPress, size = 24, color, disabled, hitSlop = 10, label, active }: {
  name: IconName; onPress: () => void; size?: number; color?: string; disabled?: boolean; hitSlop?: number; label?: string; active?: boolean;
}) => {
  const C = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={hitSlop}
      style={({ pressed }) => ({ opacity: disabled ? 0.35 : pressed ? 0.6 : 1, minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' })}>
      <Ionicons name={name} size={size} color={color ?? (active ? C.text : C.text)} />
    </Pressable>
  );
};

// kerek ikonos gomb (művelet-sor)
export function RoundButton({ icon, onPress, label, active, danger }: { icon: IconName; onPress: () => void; label: string; active?: boolean; danger?: boolean }) {
  const C = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={() => { haptic('tap'); onPress(); }}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: active ? C.accent : C.card3, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
      <Icon name={icon} size={21} color={active ? C.accentInk : danger ? C.bad : C.text} />
    </Pressable>
  );
}

const shelfStyles = (C: Colors) => ({
  shelfTitle: { color: C.text, fontSize: 20, fontWeight: '700' as const, paddingHorizontal: 16, marginBottom: 12 },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '600' as const, marginTop: 8 },
  cardSub: { color: C.muted, fontSize: 12.5, marginTop: 2 },
});
export const useCardStyles = () => useStyles(shelfStyles);

export function Shelf<T>({ title, data, render, loading }: { title: string; data: T[]; render: (item: T) => ReactNode; loading?: boolean }) {
  const s = useStyles(shelfStyles);
  if (loading) return <SkeletonShelf title={title} />;
  if (!data.length) return null;
  return (
    <View style={{ marginBottom: 26 }}>
      <Text accessibilityRole="header" style={s.shelfTitle}>{title}</Text>
      <FlatList horizontal data={data} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
        keyExtractor={(_, i) => String(i)} renderItem={({ item }) => <>{render(item)}</>} />
    </View>
  );
}

export const SectionTitle = ({ children, right }: { children: ReactNode; right?: ReactNode }) => {
  const s = useStyles(shelfStyles);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 }}>
      <Text accessibilityRole="header" style={s.shelfTitle}>{children}</Text>
      {right}
    </View>
  );
};

export const AlbumCard = memo(function AlbumCard({ album, onPress, width = 140 }: { album: CatAlbum; onPress: () => void; width?: number }) {
  const s = useStyles(shelfStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${album.title}, ${album.artist.name}`} onPress={onPress} style={{ width }}>
      <Cover uri={album.cover_url} size={width} />
      <Text numberOfLines={1} style={s.cardTitle}>{album.title}</Text>
      <Text numberOfLines={1} style={s.cardSub}>{album.artist.name}{album.year ? ` · ${album.year}` : ''}</Text>
    </Pressable>
  );
});

export const ArtistCard = memo(function ArtistCard({ artist, onPress, width = 120 }: { artist: CatArtist; onPress: () => void; width?: number }) {
  const s = useStyles(shelfStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={artist.name} onPress={onPress} style={{ width, alignItems: 'center' }}>
      <Cover uri={artist.image_url} size={width} round label={artist.name} />
      <Text numberOfLines={1} style={[s.cardTitle, { textAlign: 'center' }]}>{artist.name}</Text>
    </Pressable>
  );
});

export const Center = ({ children }: { children: ReactNode }) => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>{children}</View>;
export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: IconName }) {
  const C = useColors();
  return (
    <Center>
      {icon ? <Icon name={icon} size={44} color={C.faint} /> : null}
      <Text style={{ color: C.text, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ color: C.muted, textAlign: 'center', lineHeight: 20 }}>{text}</Text> : null}
      {action}
    </Center>
  );
}

// ---------- betöltés-vázak (skeleton)
export function Skeleton({ w, h, r = 8, style }: { w: number | `${number}%`; h: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const C = useColors();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: true }), Animated.timing(v, { toValue: 0.45, duration: 800, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [v]);
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.card2, opacity: v }, style]} />;
}
export function SkeletonShelf({ title }: { title?: string }) {
  const s = useStyles(shelfStyles);
  return (
    <View style={{ marginBottom: 26 }}>
      {title ? <Text style={s.shelfTitle}>{title}</Text> : <Skeleton w={140} h={22} style={{ marginLeft: 16, marginBottom: 12 }} />}
      <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 16 }}>
        {[0, 1, 2].map((i) => <View key={i}><Skeleton w={140} h={140} r={10} /><Skeleton w={100} h={12} style={{ marginTop: 10 }} /><Skeleton w={70} h={10} style={{ marginTop: 6 }} /></View>)}
      </View>
    </View>
  );
}
export function SkeletonRows({ n = 6 }: { n?: number }) {
  return (
    <View style={{ gap: 14, paddingHorizontal: 16, paddingTop: 8 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Skeleton w={48} h={48} r={7} />
          <View style={{ gap: 7 }}><Skeleton w={170} h={13} /><Skeleton w={110} h={10} /></View>
        </View>
      ))}
    </View>
  );
}

// ---------- szegmentált választó és szűrő-chip
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; icon?: IconName }[]; onChange: (v: T) => void }) {
  const C = useColors();
  return (
    <View style={{ flexDirection: 'row', padding: 3, gap: 2, borderRadius: 12, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { haptic('select'); onChange(o.id); }}
            style={{ flex: 1, height: 36, borderRadius: 9, backgroundColor: on ? C.card3 : 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
            {o.icon ? <Icon name={o.icon} size={16} color={on ? C.text : C.muted} /> : null}
            <Text style={{ color: on ? C.text : C.muted, fontWeight: '600', fontSize: 13.5 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) {
  const C = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={() => { haptic('select'); onPress(); }}
      style={{ height: 34, paddingHorizontal: 14, borderRadius: R.pill, backgroundColor: on ? C.accent : C.card2, flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
      {icon ? <Icon name={icon} size={15} color={on ? C.accentInk : C.muted} /> : null}
      <Text style={{ color: on ? C.accentInk : C.text, fontWeight: '600', fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );
}

// ---------- lista-sor (beállítások, menük)
export function Row({ icon, label, sub, onPress, right, danger, chevron }: { icon?: IconName; label: string; sub?: string; onPress?: () => void; right?: ReactNode; danger?: boolean; chevron?: boolean }) {
  const C = useColors();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress ? () => { haptic('tap'); onPress(); } : undefined} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13, minHeight: 52, backgroundColor: pressed ? C.hover : 'transparent' })}>
      {icon ? <Icon name={icon} size={21} color={danger ? C.bad : C.text} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? C.bad : C.text, fontSize: 16 }}>{label}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 13, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {right}
      {chevron ? <Icon name="chevron-forward" size={18} color={C.faint} /> : null}
    </Pressable>
  );
}

export function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const C = useColors();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => { haptic('select'); onChange(!value); }} hitSlop={8}
      style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: value ? C.accent : C.card3, justifyContent: 'center', paddingHorizontal: 3 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: value ? C.accentInk : C.muted, alignSelf: value ? 'flex-end' : 'flex-start' }} />
    </Pressable>
  );
}

// ---------- alsó lap (bottom sheet)
export function Sheet({ visible, onClose, children, title, maxHeight }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string; maxHeight?: number | `${number}%` }) {
  const C = useColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: C.scrim }} onPress={onClose} accessibilityLabel={t('common.close')} />
      <View style={{ backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 34, paddingTop: 8, maxHeight: maxHeight ?? '88%' }}>
        <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: C.line2, marginBottom: 10 }} />
        {title ? <Text accessibilityRole="header" style={{ color: C.text, fontSize: 18, fontWeight: '700', paddingHorizontal: 18, paddingBottom: 8 }}>{title}</Text> : null}
        {children}
      </View>
    </Modal>
  );
}
