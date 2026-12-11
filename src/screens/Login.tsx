import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Moon } from '../components/Logo';
import { Button, Icon } from '../components/ui';
import { ApiError } from '../lib/api';
import { t, type Key } from '../lib/i18n';
import { useSession } from '../store/session';
import { R, useColors, useStyles, type Colors } from '../theme';

const styles = (C: Colors) => ({
  wrap: { flexGrow: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 28, gap: 8 },
  h1: { color: C.text, fontSize: 28, fontWeight: '700' as const, marginTop: 14 },
  sub: { color: C.muted, fontSize: 15, textAlign: 'center' as const },
  input: { height: 50, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line2, color: C.text, paddingHorizontal: 16, fontSize: 16 },
  pw: { flexDirection: 'row' as const, alignItems: 'center' as const, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line2 },
  pwInput: { flex: 1, height: 50, color: C.text, paddingHorizontal: 16, fontSize: 16 },
  err: { color: C.bad, textAlign: 'center' as const, fontSize: 14 },
  legal: { color: C.faint, marginTop: 18, fontSize: 13, textAlign: 'center' as const },
});

export function LoginScreen() {
  const C = useColors();
  const s = useStyles(styles);
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const session = useSession();
  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);

  const fail = (e: unknown) => {
    const key = e instanceof ApiError ? (e.offline ? 'auth.offline' : (`auth.${e.code}` as Key)) : 'auth.generic';
    const msg = t(key);
    setErr(msg === key ? t('auth.generic') : msg);
  };
  const submit = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      if (ticket) await session.twofa(ticket, code.trim());
      else { const r = await session.login(login.trim(), pw); if (r) { setTicket(r.twofa); setCode(''); } }
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
          <Moon size={72} color={C.text} />
          <Text accessibilityRole="header" style={s.h1}>{t('auth.welcome')}</Text>
          <Text style={s.sub}>{ticket ? t('auth.twofa') : t('auth.sub')}</Text>
          <View style={{ width: '100%', gap: 12, marginTop: 10 }}>
            {!ticket ? <>
              <TextInput value={login} onChangeText={setLogin} placeholder={t('auth.login')} placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false}
                textContentType="username" autoComplete="username" keyboardType="email-address" returnKeyType="next" onSubmitEditing={() => pwRef.current?.focus()} style={s.input} accessibilityLabel={t('auth.login')} />
              <View style={s.pw}>
                <TextInput ref={pwRef} value={pw} onChangeText={setPw} placeholder={t('auth.password')} placeholderTextColor={C.faint} secureTextEntry={!showPw}
                  textContentType="password" autoComplete="current-password" autoCapitalize="none" onSubmitEditing={submit} returnKeyType="go" style={s.pwInput} accessibilityLabel={t('auth.password')} />
                <Pressable accessibilityRole="button" accessibilityLabel={showPw ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'} onPress={() => setShowPw((v) => !v)} hitSlop={8} style={{ paddingHorizontal: 14 }}>
                  <Icon name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
                </Pressable>
              </View>
            </> : (
              <TextInput value={code} onChangeText={setCode} placeholder={t('auth.code')} placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} autoFocus
                textContentType="oneTimeCode" keyboardType="number-pad" style={[s.input, { textAlign: 'center', letterSpacing: 4, fontSize: 20 }]} onSubmitEditing={submit} />
            )}
            {err ? <Text accessibilityLiveRegion="polite" style={s.err}>{err}</Text> : null}
            <Button title={ticket ? t('auth.verify') : t('auth.signin')} onPress={submit} loading={busy} disabled={ticket ? !code.trim() : !login.trim() || !pw} />
            {ticket ? <Button variant="ghost" title={t('auth.back')} onPress={() => { setTicket(null); setErr(''); }} /> : null}
          </View>
          {!ticket ? <Text style={s.legal}>{t('auth.noAccount')}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
