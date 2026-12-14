import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Host } from './components/Host';
import { RootNavigator } from './navigation';
import { useSession } from './store/session';
import { useLibrary } from './store/library';
import { useCatalog } from './store/catalog';
import { useJam } from './store/jam';
import { usePlayer } from './store/player';
import { useSettings } from './store/settings';
import { useOffline } from './store/offline';
import { useColors } from './theme';

export default function App() {
  const C = useColors();
  const ready = useSession((s) => s.ready);
  const settingsReady = useSettings((s) => s.ready);
  const language = useSettings((s) => s.language);
  const user = useSession((s) => s.user);

  useEffect(() => { void useSettings.getState().load().then(() => useOffline.getState().load()); void useSession.getState().boot(); }, []);
  useEffect(() => {
    if (user) { void useLibrary.getState().load(); void useCatalog.getState().load(); void usePlayer.getState().restore(); }
    else { useLibrary.getState().reset(); void useJam.getState().leave(); }
  }, [user]);

  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style={C.dark ? 'light' : 'dark'} />
      {ready && settingsReady ? <RootNavigator key={language} /> : <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.text} /></View>}
      <Host />
    </SafeAreaProvider>
  );
}
