// Profil szerkesztése: megjelenő név és bemutatkozás (a profilkép a weboldalon állítható, Luno Plus)
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Button, Icon } from '../components/ui';
import { ApiError, patch } from '../lib/api';
import { t } from '../lib/i18n';
import { useSession } from '../store/session';
import { haptic, toast } from '../store/ui';
import { R, useColors, useStyles, type Colors } from '../theme';

const BIO_MAX = 300;
const NAME_MAX = 64;

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { color: C.text, fontSize: 18, fontWeight: '700' as const },
  label: { color: C.muted, fontSize: 12, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const, marginBottom: 8 },
  input: { borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line2, color: C.text, paddingHorizontal: 14, fontSize: 16 },
  muted: { color: C.muted, fontSize: 13.5, lineHeight: 19 },
});

export function ProfileScreen() {
  const C = useColors();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const user = useSession((u) => u.user);
  const [name, setName] = useState(user?.display_name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== (user?.display_name ?? '') || bio.trim() !== (user?.bio ?? '');

  const save = async () => {
    setBusy(true);
    try {
      await patch('/v1/me/profile', { display_name: name.trim(), bio: bio.trim() });
      await useSession.getState().refresh();
      haptic('ok');
      toast(t('profile.saved'), 'ok');
      nav.goBack();
    } catch (e) {
      toast(e instanceof ApiError && e.code === 'name_taken' ? 'This name is already taken.' : e instanceof ApiError && e.offline ? t('err.offline') : t('err.generic'), 'error');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => nav.goBack()} hitSlop={12}><Icon name="chevron-back" size={28} /></Pressable>
        <Text accessibilityRole="header" style={s.h1}>{t('profile.title')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 22 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 10 }}>
            <Avatar uri={user?.avatar_url} name={user?.username} size={96} />
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>@{user?.username}</Text>
            <Text style={[s.muted, { textAlign: 'center' }]}>{t('profile.avatarNote')}</Text>
          </View>
          <View>
            <Text style={s.label}>{t('profile.name')}</Text>
            <TextInput value={name} onChangeText={setName} maxLength={NAME_MAX} placeholder={user?.username} placeholderTextColor={C.faint} style={[s.input, { height: 50 }]} accessibilityLabel={t('profile.name')} />
          </View>
          <View>
            <Text style={s.label}>{t('profile.bio')}</Text>
            <TextInput value={bio} onChangeText={setBio} maxLength={BIO_MAX} multiline placeholder={t('profile.bioPh')} placeholderTextColor={C.faint}
              style={[s.input, { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }]} accessibilityLabel={t('profile.bio')} />
            <Text style={[s.muted, { textAlign: 'right', marginTop: 4 }]}>{bio.length}/{BIO_MAX}</Text>
          </View>
          <View>
            <Text style={s.label}>{t('profile.plan')}</Text>
            <Text style={{ color: C.text, fontSize: 16 }}>{user?.plan === 'plus' ? 'Luno Plus' : 'Free'}</Text>
          </View>
          <Button title={t('common.save')} onPress={() => void save()} loading={busy} disabled={!dirty} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
