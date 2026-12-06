import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './navigation';
import { useSession } from './store/session';
import { useLibrary } from './store/library';
import { useCatalog } from './store/catalog';
import { C } from './theme';

export default function App() {
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);

  useEffect(() => { void useSession.getState().boot(); }, []);
  useEffect(() => {
    if (user) { void useLibrary.getState().load(); void useCatalog.getState().load(); }
    else { useLibrary.getState().reset(); }
  }, [user]);

  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style="light" />
      {ready ? <RootNavigator /> : <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.text} /></View>}
    </SafeAreaProvider>
  );
}
