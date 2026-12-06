import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { Button, Cover, Icon } from '../components/ui';
import { defaultServer, serverUrl, setServerUrl } from '../lib/api';
import { t } from '../lib/i18n';
import { useCatalog } from '../store/catalog';
import { useSession } from '../store/session';
import { C, R } from '../theme';

export function SettingsScreen() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const user = useSession((s) => s.user);
  const [server, setServer] = useState(serverUrl());

  const saveServer = async (v: string) => {
    await setServerUrl(v);
    setServer(serverUrl());
    void useCatalog.getState().load(true);
    Alert.alert('Luno', `${t('settings.server')}: ${serverUrl()}`);
  };
  const signOut = () => Alert.alert(t('settings.signout'), undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('settings.signout'), style: 'destructive', onPress: () => { void useSession.getState().logout(); } },
  ]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Pressable onPress={() => nav.goBack()} hitSlop={12}><Icon name="chevron-back" size={28} /></Pressable>
        <Text style={s.h1}>{t('settings.title')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 22 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>{t('settings.account')}</Text>
          <View style={s.card}>
            <Cover uri={user?.avatar_url} size={56} round label={user?.username} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{user?.display_name || user?.username}</Text>
              <Text style={s.muted}>{user?.email}</Text>
              {user?.plan ? <Text style={s.muted}>Plan: {user.plan}</Text> : null}
            </View>
          </View>
          <Button variant="soft" title={t('settings.signout')} icon="log-out-outline" onPress={signOut} style={{ marginTop: 12 }} />
        </View>
        <View>
          <Text style={s.label}>{t('settings.server')}</Text>
          <TextInput value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={s.input} onSubmitEditing={() => void saveServer(server)} />
          <Text style={[s.muted, { marginTop: 6 }]}>{t('settings.serverHint')}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Button title={t('common.save')} onPress={() => void saveServer(server)} style={{ flex: 1 }} />
            <Button variant="ghost" title={t('settings.reset')} onPress={() => void saveServer(defaultServer())} style={{ flex: 1 }} />
          </View>
        </View>
        <View>
          <Text style={s.label}>{t('settings.about')}</Text>
          <Text style={s.muted}>Luno {Constants.expoConfig?.version ?? ''}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  h1: { color: C.text, fontSize: 18, fontWeight: '700' },
  label: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: R.lg, padding: 14 },
  name: { color: C.text, fontSize: 17, fontWeight: '700' },
  muted: { color: C.muted, fontSize: 13.5 },
  input: { height: 48, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line2, color: C.text, paddingHorizontal: 14, fontSize: 15 },
});
