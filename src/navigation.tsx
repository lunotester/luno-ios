import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { navRef } from './navRef';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBar, createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { View } from 'react-native';
import { Icon } from './components/ui';
import { MiniPlayer } from './components/MiniPlayer';
import { TrackMenuProvider } from './components/TrackMenu';
import { t } from './lib/i18n';
import { useSession } from './store/session';
import { C } from './theme';
import { HomeScreen } from './screens/Home';
import { SearchScreen } from './screens/Search';
import { LibraryScreen } from './screens/Library';
import { CollectionScreen } from './screens/Collection';
import { NowPlayingScreen } from './screens/NowPlaying';
import { SettingsScreen } from './screens/Settings';
import { LoginScreen } from './screens/Login';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, border: C.line, primary: C.text, text: C.text } };

function TabBar(props: BottomTabBarProps) {
  return (
    <View style={{ backgroundColor: C.bg }}>
      <MiniPlayer />
      <BottomTabBar {...props} />
    </View>
  );
}

function Tabs() {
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

export function RootNavigator() {
  const user = useSession((s) => s.user);
  return (
    <NavigationContainer ref={navRef} theme={theme}>
      {!user ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}><Stack.Screen name="Login" component={LoginScreen} /></Stack.Navigator>
      ) : (
        <TrackMenuProvider>
          <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="Album" component={CollectionScreen} initialParams={{ kind: 'album' }} />
            <Stack.Screen name="Artist" component={CollectionScreen} initialParams={{ kind: 'artist' }} />
            <Stack.Screen name="Playlist" component={CollectionScreen} initialParams={{ kind: 'playlist' }} />
            <Stack.Screen name="Mix" component={CollectionScreen} initialParams={{ kind: 'mix' }} />
            <Stack.Screen name="Liked" component={CollectionScreen} initialParams={{ kind: 'liked' }} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="NowPlaying" component={NowPlayingScreen} options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          </Stack.Navigator>
        </TrackMenuProvider>
      )}
    </NavigationContainer>
  );
}
