// Jam: közös zenehallgatás – indítás (privát / publikus), csatlakozás kóddal vagy linkkel, hallgatók
import { useState } from 'react';
import { Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, Icon, Segmented } from '../components/ui';
import { abs, serverUrl } from '../lib/api';
import { t } from '../lib/i18n';
import { jamLink, useJam } from '../store/jam';
import { confirmDialog } from '../store/ui';
import { R, useColors, useStyles, type Colors } from '../theme';

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { color: C.text, fontSize: 18, fontWeight: '700' as const },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: 16, gap: 12 },
  label: { color: C.muted, fontSize: 12, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  input: { height: 50, borderRadius: R.md, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line2, color: C.text, paddingHorizontal: 14, fontSize: 16 },
  code: { color: C.text, fontSize: 34, fontWeight: '800' as const, letterSpacing: 6, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
});

export function JamScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const jam = useJam((j) => j.jam);
  const busy = useJam((j) => j.busy);
  const [pub, setPub] = useState<'private' | 'public'>('private');
  const [raw, setRaw] = useState('');

  const leave = async () => {
    const host = jam?.host;
    if (await confirmDialog({ title: host ? t('jam.end') : t('jam.leave'), ok: host ? t('jam.end') : t('jam.leave'), danger: true })) void useJam.getState().leave();
  };
  const invite = () => { if (jam) { const url = jamLink(serverUrl(), jam.code); void Share.share({ message: `Luno Jam – ${jam.code}\n${url}`, url }).catch(() => {}); } };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => nav.goBack()} hitSlop={12}><Icon name="chevron-back" size={28} /></Pressable>
        <Text accessibilityRole="header" style={s.h1}>{t('jam.title')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        {jam ? (
          <>
            <View style={s.card}>
              <Text style={s.label}>{t('jam.code')}</Text>
              <Text selectable accessibilityLabel={`${t('jam.code')} ${jam.code.split('').join(' ')}`} style={s.code}>{jam.code}</Text>
              <Text style={[s.muted, { textAlign: 'center' }]}>{jam.host ? t('jam.hostNote') : t('jam.guestNote')}</Text>
              <Button icon="share-outline" title={t('jam.copy')} onPress={invite} />
            </View>
            <View style={s.card}>
              <Text style={s.label}>{t('jam.members', { n: jam.members.length, max: jam.max })}</Text>
              {jam.members.map((m) => (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar uri={abs(m.avatar_url)} name={m.name} size={40} />
                  <Text style={{ flex: 1, color: C.text, fontSize: 16 }}>{m.name}</Text>
                  {m.host ? <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: C.card3 }}><Text style={{ color: C.text, fontSize: 12, fontWeight: '700' }}>{t('jam.host')}</Text></View> : null}
                </View>
              ))}
            </View>
            <Button variant="soft" danger={false} icon="exit-outline" title={jam.host ? t('jam.end') : t('jam.leave')} onPress={() => void leave()} />
          </>
        ) : (
          <>
            <View style={s.card}>
              <Text style={s.h1}>{t('jam.new')}</Text>
              <Text style={s.muted}>{t('jam.sub')}</Text>
              <Segmented value={pub} onChange={setPub} options={[{ id: 'private', label: t('jam.private'), icon: 'lock-closed-outline' }, { id: 'public', label: t('jam.public'), icon: 'globe-outline' }]} />
              <Text style={s.muted}>{pub === 'private' ? t('jam.privateDesc') : t('jam.publicDesc')}</Text>
              <Button icon="radio-outline" title={t('jam.start')} loading={busy} onPress={() => void useJam.getState().start(pub === 'public')} />
            </View>
            <View style={s.card}>
              <Text style={s.h1}>{t('jam.joinTitle')}</Text>
              <TextInput value={raw} onChangeText={setRaw} placeholder={t('jam.joinPh')} placeholderTextColor={C.faint} autoCapitalize="characters" autoCorrect={false}
                style={s.input} returnKeyType="go" onSubmitEditing={() => void useJam.getState().join(raw)} accessibilityLabel={t('jam.joinPh')} />
              <Button variant="soft" icon="enter-outline" title={t('jam.join')} loading={busy} disabled={!raw.trim()} onPress={() => void useJam.getState().join(raw)} />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
