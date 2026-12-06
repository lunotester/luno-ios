// Egyszerű hu/en fordítás az eszköz nyelve alapján
import { getLocales } from 'expo-localization';

const hu = {
  'tab.home': 'Főoldal', 'tab.search': 'Keresés', 'tab.library': 'Könyvtár',
  'auth.welcome': 'Üdv a Lunóban', 'auth.sub': 'Jelentkezz be a zenéidhez', 'auth.login': 'Felhasználónév vagy e-mail', 'auth.password': 'Jelszó',
  'auth.signin': 'Bejelentkezés', 'auth.code': '2FA kód', 'auth.verify': 'Megerősítés', 'auth.back': 'Vissza',
  'auth.twofa': 'Add meg a hitelesítő alkalmazás kódját (vagy egy helyreállító kódot).',
  'auth.bad_credentials': 'Hibás név vagy jelszó.', 'auth.bad_code': 'Hibás kód.', 'auth.ticket_expired': 'A munkamenet lejárt, jelentkezz be újra.',
  'auth.offline': 'Nincs kapcsolat a szerverrel.', 'auth.generic': 'Valami hiba történt.', 'auth.noAccount': 'Fiókot a weboldalon tudsz létrehozni.',
  'home.mixes': 'Napi mixek', 'home.albums': 'Albumok', 'home.saved': 'Legtöbbet mentett', 'home.artists': 'Előadók', 'home.playlists': 'Listák', 'home.recent': 'Friss számok', 'home.mix': 'Mix {n}',
  'home.error': 'Nem sikerült betölteni', 'common.retry': 'Újra', 'common.cancel': 'Mégse', 'common.play': 'Lejátszás', 'common.shuffle': 'Keverés', 'common.save': 'Mentés', 'common.saved': 'Mentve',
  'search.ph': 'Szám, album, előadó…', 'search.tracks': 'Számok', 'search.albums': 'Albumok', 'search.artists': 'Előadók', 'search.empty': 'Nincs találat', 'search.hint': 'Keress a Luno katalógusában',
  'lib.title': 'Könyvtár', 'lib.liked': 'Kedvelt számok', 'lib.playlists': 'Saját listák', 'lib.albums': 'Mentett albumok', 'lib.empty': 'Itt még nincs semmi',
  'lib.newList': 'Új lista', 'lib.name': 'Lista neve', 'lib.create': 'Létrehozás',
  'count.tracks': '{n} szám', 'count.albums': '{n} album', 'kind.album': 'Album', 'kind.artist': 'Előadó', 'kind.playlist': 'Lista', 'kind.mix': 'Mix',
  'player.queue': 'Sor', 'player.lyrics': 'Dalszöveg', 'player.noLyrics': 'Ehhez a számhoz nincs dalszöveg.', 'player.nothing': 'Nem szól semmi', 'player.next': 'Következő',
  'track.addTo': 'Listához adás', 'track.like': 'Kedvelés', 'track.unlike': 'Kedvelés törlése', 'track.goAlbum': 'Album megnyitása', 'track.goArtist': 'Előadó megnyitása',
  'track.playNext': 'Lejátszás következőként', 'track.addQueue': 'Hozzáadás a sorhoz', 'track.removeFromList': 'Eltávolítás a listából',
  'settings.title': 'Beállítások', 'settings.account': 'Fiók', 'settings.signout': 'Kijelentkezés', 'settings.server': 'Szerver címe',
  'settings.serverHint': 'Csak akkor módosítsd, ha tudod, mit csinálsz.', 'settings.reset': 'Alapértelmezett', 'settings.about': 'Névjegy',
  'err.limit': 'Elérted a csomagod korlátját.',
};
const en: Record<keyof typeof hu, string> = {
  'tab.home': 'Home', 'tab.search': 'Search', 'tab.library': 'Library',
  'auth.welcome': 'Welcome to Luno', 'auth.sub': 'Sign in to your music', 'auth.login': 'Username or email', 'auth.password': 'Password',
  'auth.signin': 'Sign in', 'auth.code': '2FA code', 'auth.verify': 'Verify', 'auth.back': 'Back',
  'auth.twofa': 'Enter the code from your authenticator app (or a recovery code).',
  'auth.bad_credentials': 'Wrong name or password.', 'auth.bad_code': 'Wrong code.', 'auth.ticket_expired': 'Session expired, please sign in again.',
  'auth.offline': 'Cannot reach the server.', 'auth.generic': 'Something went wrong.', 'auth.noAccount': 'Create an account on the website.',
  'home.mixes': 'Daily mixes', 'home.albums': 'Albums', 'home.saved': 'Most saved', 'home.artists': 'Artists', 'home.playlists': 'Playlists', 'home.recent': 'New tracks', 'home.mix': 'Mix {n}',
  'home.error': 'Could not load', 'common.retry': 'Retry', 'common.cancel': 'Cancel', 'common.play': 'Play', 'common.shuffle': 'Shuffle', 'common.save': 'Save', 'common.saved': 'Saved',
  'search.ph': 'Track, album, artist…', 'search.tracks': 'Tracks', 'search.albums': 'Albums', 'search.artists': 'Artists', 'search.empty': 'No results', 'search.hint': 'Search the Luno catalog',
  'lib.title': 'Library', 'lib.liked': 'Liked tracks', 'lib.playlists': 'Your playlists', 'lib.albums': 'Saved albums', 'lib.empty': 'Nothing here yet',
  'lib.newList': 'New playlist', 'lib.name': 'Playlist name', 'lib.create': 'Create',
  'count.tracks': '{n} tracks', 'count.albums': '{n} albums', 'kind.album': 'Album', 'kind.artist': 'Artist', 'kind.playlist': 'Playlist', 'kind.mix': 'Mix',
  'player.queue': 'Queue', 'player.lyrics': 'Lyrics', 'player.noLyrics': 'No lyrics for this track.', 'player.nothing': 'Nothing playing', 'player.next': 'Up next',
  'track.addTo': 'Add to playlist', 'track.like': 'Like', 'track.unlike': 'Remove like', 'track.goAlbum': 'Go to album', 'track.goArtist': 'Go to artist',
  'track.playNext': 'Play next', 'track.addQueue': 'Add to queue', 'track.removeFromList': 'Remove from playlist',
  'settings.title': 'Settings', 'settings.account': 'Account', 'settings.signout': 'Sign out', 'settings.server': 'Server address',
  'settings.serverHint': 'Only change this if you know what you are doing.', 'settings.reset': 'Default', 'settings.about': 'About',
  'err.limit': 'You reached your plan limit.',
};
export type Key = keyof typeof hu;
const lang = (() => { try { return (getLocales()[0]?.languageCode || 'en').toLowerCase(); } catch { return 'en'; } })();
const dict: Record<string, string> = lang === 'hu' ? hu : en;

export function t(key: Key, vars?: Record<string, string | number>): string {
  let s = dict[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
