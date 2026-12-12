import { useEffect, useMemo } from 'react';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { navRef, navigate } from './navRef';
import { navRestore } from './store/settings';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBar, createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Linking, Pressable, Text, View } from 'react-native';
import { Icon } from './components/ui';
import { MiniPlayer } from './components/MiniPlayer';
import { TrackMenuProvider } from './components/TrackMenu';
import { parseShareLink } from './lib/share';
import { t } from './lib/i18n';
import { useCatalog } from './store/catalog';
import { useJam, parseJamCode } from './store/jam';
import { useLibrary } from './store/library';
import { useSession } from './store/session';
import { useUI } from './store/ui';
import { useColors } from './theme';
import { HomeScreen } from './screens/Home';
import { SearchScreen } from './screens/Search';
import { LibraryScreen } from './screens/Library';
import { CollectionScreen } from './screens/Collection';
import { NowPlayingScreen } from './screens/NowPlaying';
import { SettingsScreen } from './screens/Settings';
import { ProfileScreen } from './screens/Profile';
import { JamScreen } from './screens/Jam';
import { LoginScreen } from './screens/Login';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function OfflineBanner() {
  const C = useColors();
  const offline = useUI((s) => s.offline);
  if (!offline) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('offline.retry')} onPress={() => { void useCatalog.getState().load(true); void useLibrary.getState().load(); }}
      style={{ marginHorizontal: 8, marginBottom: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.card3, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon name="cloud-offline-outline" size={16} color={C.warn} />
      <Text style={{ color: C.text, fontSize: 13, flex: 1 }}>{t('offline.badge')}</Text>
      <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>{t('offline.retry')}</Text>
    </Pressable>
  );
}

function TabBar(props: BottomTabBarProps) {
  const C = useColors();
  return (
    <View style={{ backgroundColor: C.bg }}>
      <OfflineBanner />
      <MiniPlayer />
      <BottomTabBar {...props} />
    </View>
  );
}

function Tabs() {
  const C = useColors();
  return (
    <Tab.Navigator tabBar={(p) => <TabBar {...p} />} screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.text, tabBarInactiveTintColor: C.muted,
      tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line },
    }}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: t('tab.home'), tabBarIcon: ({ color, focused }) => <Icon name={focused ? 'home' : 'home-outline'} color={color} size={23} /> }} />
      <Tab.Screen name="Search" component={SearchScreen} options={{ title: t('tab.search'), tabBarIcon: ({ color, focused }) => <Icon name={focused ? 'search' : 'search-outline'} color={color} size={23} /> }} />
      <Tab.Screen name="Library" component={LibraryScreen} options={{ title: t('tab.library'), tabBarIcon: ({ color, focused }) => <Icon name={focused ? 'library' : 'library-outline'} color={color} size={23} /> }} />
    </Tab.Navigator>
  );
}

// luno://p/<kód>?invite=… és luno://jam/<kód> (vagy a szerver https linkje) megnyitása
function useDeepLinks(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const handle = (url?: string | null) => {
      if (!url) return;
      const jam = parseJamCode(url.replace(/^luno:\/\//i, '/'));
      if (jam) { void useJam.getState().join(jam).then((ok) => { if (ok) navigate('Jam'); }); return; }
      const link = parseShareLink(url.replace(/^luno:\/\//i, '/'));
      if (link) navigate('Shared', { code: link.code, invite: link.invite });
    };
    void Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, [enabled]);
}

export function RootNavigator() {
  const user = useSession((s) => s.user);
  const C = useColors();
  const theme = useMemo(() => {
    const base = C.dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: C.bg, card: C.bg, border: C.line, primary: C.text, text: C.text } };
  }, [C]);
  useDeepLinks(!!user);
  return (
    <NavigationContainer ref={navRef} theme={theme} initialState={navRestore as never}>
      {!user ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}><Stack.Screen name="Login" component={LoginScreen} /></Stack.Navigator>
      ) : (
        <TrackMenuProvider>
          <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="Album" component={CollectionScreen} initialParams={{ kind: 'album' }} />
            <Stack.Screen name="Artist" component={CollectionScreen} initialParams={{ kind: 'artist' }} />
            <Stack.Screen name="Playlist" component={CollectionScreen} initialParams={{ kind: 'playlist' }} />
            <Stack.Screen name="Shared" component={CollectionScreen} initialParams={{ kind: 'shared' }} />
            <Stack.Screen name="Mix" component={CollectionScreen} initialParams={{ kind: 'mix' }} />
            <Stack.Screen name="Liked" component={CollectionScreen} initialParams={{ kind: 'liked' }} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Jam" component={JamScreen} />
            <Stack.Screen name="NowPlaying" component={NowPlayingScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: true }} />
          </Stack.Navigator>
        </TrackMenuProvider>
      )}
    </NavigationContainer>
  );
}
