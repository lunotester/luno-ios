// Globális felület: értesítések (toast) és megerősítő / beviteli párbeszédablak
import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon } from './ui';
import { t } from '../lib/i18n';
import { useUI, type ToastItem } from '../store/ui';
import { R, useColors } from '../theme';

function ToastView({ item }: { item: ToastItem }) {
  const C = useColors();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, useNativeDriver: true, bounciness: 6 }).start(); }, [v]);
  const color = item.kind === 'ok' ? C.ok : item.kind === 'error' ? C.bad : C.muted;
  return (
    <Animated.View accessibilityLiveRegion="polite" style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card3, borderRadius: R.md, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: C.line2 }}>
        <Icon name={item.kind === 'ok' ? 'checkmark-circle' : item.kind === 'error' ? 'alert-circle' : 'information-circle'} size={20} color={color} />
        <Text style={{ color: C.text, fontSize: 14.5, flex: 1 }}>{item.text}</Text>
      </View>
    </Animated.View>
  );
}

function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const insets = useSafeAreaInsets();
  if (!toasts.length) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, gap: 8, zIndex: 100 }}>
      {toasts.map((t) => <ToastView key={t.id} item={t} />)}
    </View>
  );
}

function Dialog() {
  const C = useColors();
  const d = useUI((s) => s.dialog);
  const [val, setVal] = useState('');
  useEffect(() => { setVal(d?.input?.value ?? ''); }, [d]);
  const close = (v: string | boolean | null) => { const r = d?.resolve; useUI.setState({ dialog: null }); r?.(v); };
  return (
    <Modal visible={!!d} transparent animationType="fade" onRequestClose={() => close(d?.input ? null : false)} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: C.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }} onPress={() => close(d?.input ? null : false)}>
          {d ? (
            <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 420, backgroundColor: C.card, borderRadius: R.lg, padding: 18, gap: 14 }}>
              <Text accessibilityRole="header" style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>{d.title}</Text>
              {d.text ? <Text style={{ color: C.muted, fontSize: 15, lineHeight: 21 }}>{d.text}</Text> : null}
              {d.input ? (
                <TextInput value={val} onChangeText={setVal} autoFocus maxLength={d.input.max ?? 200} placeholder={d.input.placeholder} placeholderTextColor={C.faint}
                  autoCapitalize={d.input.url ? 'none' : 'sentences'} autoCorrect={!d.input.url} keyboardType={d.input.url ? 'url' : 'default'}
                  returnKeyType="done" onSubmitEditing={() => { if (val.trim()) close(val.trim()); }}
                  style={{ height: 48, borderRadius: R.md, backgroundColor: C.card3, borderWidth: 1, borderColor: C.line2, color: C.text, paddingHorizontal: 14, fontSize: 16 }} />
              ) : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button variant="ghost" title={d.cancel ?? t('common.cancel')} onPress={() => close(d.input ? null : false)} style={{ flex: 1 }} />
                <Button title={d.ok} danger={d.danger} disabled={!!d.input && !val.trim()} onPress={() => close(d.input ? val.trim() : true)} style={{ flex: 1 }} />
              </View>
            </Pressable>
          ) : null}
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Host() {
  return <><Toasts /><Dialog /></>;
}
