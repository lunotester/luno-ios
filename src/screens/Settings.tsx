import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { Avatar, Button, Icon, Row, Segmented, Sheet, Switch } from '../components/ui';
import { LANGS, t, type Lang } from '../lib/i18n';
import { useJam } from '../store/jam';
import { useOffline } from '../store/offline';
import { usePlayer } from '../store/player';
import { useSession } from '../store/session';
import { useSettings, type ThemeMode } from '../store/settings';
import { confirmDialog, haptic, toast } from '../store/ui';
import { ACCENTS, R, makeColors, useColors, useIsDark, useStyles, type Colors } from '../theme';

const SUPPORT_URL = 'https://dc.tryluno.hu';

const styles = (C: Colors) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, paddingHorizontal: 12, paddingVertical: 8 },
  h1: { color: C.text, fontSize: 18, fontWeight: '700' as const },
  label: { color: C.muted, fontSize: 12, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const, marginBottom: 8, paddingHorizontal: 16 },
  card: { backgroundColor: C.card, borderRadius: R.lg, overflow: 'hidden' as const },
  name: { color: C.text, fontSize: 17, fontWeight: '700' as const },
  muted: { color: C.muted, fontSize: 13.5 },
  swatches: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12, padding: 16 },
});

const SLEEP = [15, 30, 45, 60];

export function SettingsScreen() {
  const C = useColors();
  const dark = useIsDark();
  const s = useStyles(styles);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = useNavigation<any>();
  const user = useSession((u) => u.user);
  const { theme, accent, haptics, normalize, language, setTheme, setAccent, setHaptics, setNormalize, setLanguage, cacheEnabled, cacheLimitGB, setCacheEnabled, setCacheLimit } = useSettings();
  const cacheBytes = useOffline((o) => o.bytes), cacheIds = useOffline((o) => o.ids.length);
  const [limitOpen, setLimitOpen] = useState(false);
  useEffect(() => { useOffline.getState().refresh(); }, []);
  const jam = useJam((j) => j.jam);
  const sleep = usePlayer((p) => p.sleep);
  const [sleepOpen, setSleepOpen] = useState(false);

  const signOut = async () => {
    if (await confirmDialog({ title: t('settings.signout'), text: t('settings.signoutText'), ok: t('settings.signout'), danger: true })) void useSession.getState().logout();
  };
  const toggleCache = async (on: boolean) => {
    if (on) { setCacheEnabled(true); return; }
    // teljes kikapcsolás: a mentett számok is törlődnek, és a lejátszó többé nem ír a lemezre
    if (await confirmDialog({ title: t('settings.cacheOffTitle'), text: t('settings.cacheOffText'), ok: t('settings.cacheOffTitle'), danger: true })) { setCacheEnabled(false); useOffline.getState().clear(); toast(t('settings.cacheCleared'), 'ok'); }
  };
  const clearCache = async () => {
    if (await confirmDialog({ title: t('settings.cacheClear'), text: t('settings.cacheClearText'), ok: t('settings.cacheClear'), danger: true })) { useOffline.getState().clear(); toast(t('settings.cacheCleared'), 'ok'); }
  };
  const sizeLabel = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
  const limitLabel = cacheLimitGB ? `${cacheLimitGB} GB` : t('settings.cacheUnlimited');
  const sleepLabel = sleep.mode === 'off' ? t('sleep.off') : sleep.mode === 'track' ? t('sleep.endTrack') : t('sleep.min', { n: Math.max(1, Math.round((sleep.endsAt - Date.now()) / 60000)) });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.top}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => nav.goBack()} hitSlop={12}><Icon name="chevron-back" size={28} /></Pressable>
        <Text accessibilityRole="header" style={s.h1}>{t('settings.title')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 24 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>{t('settings.account')}</Text>
          <View style={s.card}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('settings.profile')} onPress={() => nav.navigate('Profile')}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, backgroundColor: pressed ? C.hover : 'transparent' })}>
              <Avatar uri={user?.avatar_url} name={user?.username} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{user?.display_name || user?.username}</Text>
                <Text style={s.muted}>{user?.email}</Text>
                <Text style={s.muted}>{user?.plan === 'plus' ? 'Luno Plus' : 'Free'}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={C.faint} />
            </Pressable>
          </View>
        </View>

        <View>
          <Text style={s.label}>{t('settings.appearance')}</Text>
          <View style={s.card}>
            <View style={{ padding: 14, gap: 10 }}>
              <Text style={{ color: C.text, fontSize: 16 }}>{t('settings.language')}</Text>
              <Segmented<Lang> value={language} onChange={(l) => { haptic('select'); setLanguage(l); }} options={LANGS.map((l) => ({ id: l.id, label: l.label, icon: 'language-outline' as const }))} />
            </View>
            <View style={{ padding: 14, paddingTop: 0, gap: 10 }}>
              <Text style={{ color: C.text, fontSize: 16 }}>{t('settings.theme')}</Text>
              <Segmented<ThemeMode> value={theme} onChange={setTheme} options={[
                { id: 'system', label: t('theme.system'), icon: 'phone-portrait-outline' }, { id: 'light', label: t('theme.light'), icon: 'sunny-outline' }, { id: 'dark', label: t('theme.dark'), icon: 'moon-outline' }]} />
            </View>
            <View style={{ padding: 14, paddingBottom: 0 }}><Text style={{ color: C.text, fontSize: 16 }}>{t('settings.accent')}</Text></View>
            <View style={s.swatches}>
              {ACCENTS.map((a) => {
                const col = makeColors(dark, a.id);
                const on = a.id === accent;
                return (
                  <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.id} accessibilityState={{ selected: on }} onPress={() => { haptic('select'); setAccent(a.id); }}
                    style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: col.accent, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 3 : 1, borderColor: on ? C.text : C.line2 }}>
                    {on ? <Icon name="checkmark" size={20} color={col.accentInk} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View>
          <Text style={s.label}>{t('settings.player')}</Text>
          <View style={s.card}>
            <Row icon="moon-outline" label={t('settings.sleep')} sub={sleepLabel} chevron onPress={() => setSleepOpen(true)} />
            <Row icon="volume-medium-outline" label={t('settings.normalize')} sub={t('settings.normalizeHint')} right={<Switch value={normalize} onChange={setNormalize} />} />
            <Row icon="phone-portrait-outline" label={t('settings.haptics')} sub={t('settings.hapticsHint')} right={<Switch value={haptics} onChange={setHaptics} />} />
            <Row icon="people-outline" label={t('settings.jam')} sub={jam ? `${t('jam.active')} · ${jam.code}` : undefined} chevron onPress={() => nav.navigate('Jam')} />
          </View>
        </View>

        <View>
          <Text style={s.label}>{t('settings.cache')}</Text>
          <View style={s.card}>
            <Row icon="cloud-download-outline" label={t('settings.cacheOn')} sub={t('settings.cacheOnHint')} right={<Switch value={cacheEnabled} onChange={(v) => void toggleCache(v)} />} />
            {cacheEnabled ? (
              <>
                <Row icon="speedometer-outline" label={t('settings.cacheLimit')} sub={limitLabel} chevron onPress={() => setLimitOpen(true)} />
                <Row icon="musical-notes-outline" label={t('settings.cacheUsed')} sub={cacheIds ? t('settings.cacheUsedHint', { size: sizeLabel(cacheBytes), n: cacheIds }) : t('settings.cacheNone')} />
                {cacheIds ? <Row icon="trash-outline" label={t('settings.cacheClear')} onPress={() => void clearCache()} /> : null}
              </>
            ) : null}
          </View>
        </View>

        <View>
          <Text style={s.label}>{t('settings.support')}</Text>
          <View style={s.card}>
            <Row icon="help-buoy-outline" label={t('settings.support')} sub={t('settings.supportHint')} chevron onPress={() => void Linking.openURL(SUPPORT_URL)} />
          </View>
        </View>

        <View style={{ gap: 12 }}>
          <Button variant="soft" title={t('settings.signout')} icon="log-out-outline" onPress={() => void signOut()} />
          <Text style={[s.muted, { textAlign: 'center' }]}>Luno {Constants.expoConfig?.version ?? ''}</Text>
        </View>
      </ScrollView>

      <Sheet visible={limitOpen} onClose={() => setLimitOpen(false)} title={t('settings.cacheLimit')}>
        {[1, 2, 5, 10, 0].map((g) => <Row key={g} icon={g === cacheLimitGB ? 'checkmark-circle' : 'ellipse-outline'} label={g ? `${g} GB` : t('settings.cacheUnlimited')} onPress={() => { setCacheLimit(g); setLimitOpen(false); }} />)}
      </Sheet>

      <Sheet visible={sleepOpen} onClose={() => setSleepOpen(false)} title={t('settings.sleep')}>
        <Row label={t('sleep.off')} icon="close-circle-outline" onPress={() => { usePlayer.getState().setSleep(null); setSleepOpen(false); }} />
        {SLEEP.map((m) => <Row key={m} icon="time-outline" label={t('sleep.min', { n: m })} onPress={() => { usePlayer.getState().setSleep(m); setSleepOpen(false); }} />)}
        <Row icon="musical-note-outline" label={t('sleep.endTrack')} onPress={() => { usePlayer.getState().setSleep('track'); setSleepOpen(false); }} />
      </Sheet>
    </SafeAreaView>
  );
}
