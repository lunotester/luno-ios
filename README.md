# Luno – iOS app (React Native / Expo)

A Luno asztali app mobil változata: főoldal (napi mixek, albumok, előadók, listák), keresés, könyvtár (kedvelések, saját listák, mentések), teljes képernyős lejátszó **szavanként szinkronizált dalszöveggel**, sor, keverés/ismétlés, háttérben és zárolt képernyőn is szóló lejátszás.

Újdonságok (2.0): sötét / világos téma + kiemelőszín (mint az asztali appban), **Jam** (közös hallgatás), **lista megosztása** (link, közös szerkesztés – Plus), profil szerkesztése, alvás-időzítő, az utolsó szám folytatása újraindítás után, legutóbbi keresések, betöltés-vázak, offline-jelzés, értesítések (toast), haptikus visszajelzés, VoiceOver-feliratok, **natív Ogg Opus lejátszás** AAC tartalékkal. Linkek: `luno://p/<kód>?invite=…` (megosztott lista), `luno://jam/<kód>` (Jam).


## Hogyan lesz belőle egy IPA fájl (7 napos, ingyenes megoldás)

Windowson nem lehet iOS appot fordítani (Xcode kell), ezért a **GitHub Actions** egy macOS gépen megcsinálja helyetted. Az eredmény egy *aláíratlan* `Luno.ipa`, amit az **ingyenes Apple ID-ddel** írsz alá (Sideloadly / AltStore) – ez 7 napig érvényes, utána újra kell telepíteni / frissíteni.

### 1. Kód feltöltése GitHubra (egyszer)
1. Hozz létre egy **új, üres GitHub repót** (lehet privát is).
2. A **`mobile` mappa tartalma** legyen a repó gyökere (ne a teljes lunosystem):
   ```
   cd mobile
   git init
   git add .
   git commit -m "Luno iOS"
   git branch -M main
   git remote add origin https://github.com/<te>/<repo>.git
   git push -u origin main
   ```

### 2. IPA építése
- A push automatikusan elindítja, vagy: **GitHub → Actions → „Build iOS IPA (unsigned)" → Run workflow**.
- ~10–20 perc. Kész után a futás alján, az **Artifacts** résznél töltsd le a **Luno-ipa** zip-et, abban van a `Luno.ipa`.
- Ha elbukik, ugyanott letölthető az `xcodebuild-log` – azt küldd el, és javítom.

### 3. Telepítés az iPhone-ra (Windowsról)
1. Telepítsd a **Sideloadly**-t (https://sideloadly.io) és az **iTunes + iCloud** asztali verzióját (a *Microsoft Store-os* változat NEM jó, a weboldalról töltöttet használd).
2. Csatlakoztasd az iPhone-t USB-vel, „Megbízom ebben a számítógépben".
3. Sideloadly: húzd be a `Luno.ipa`-t, add meg az Apple ID-det → **Start**. (Javasolt egy külön Apple ID, a Sideloadly app-specifikus jelszót is kérhet: appleid.apple.com → Biztonság.)
4. iPhone: **Beállítások → Általános → VPN és eszközkezelés** → a saját Apple ID-d → **Megbízom**.
5. iOS 16+: **Beállítások → Adatvédelem és biztonság → Fejlesztői mód** → be, újraindítás.
6. Indítsd a Lunót, jelentkezz be a Luno fiókoddal.

> Alternatíva: **AltStore** – a 7 napos újraaláírást automatikusan, háttérben elvégzi, ha a gépen fut az AltServer és ugyanazon a Wi‑Fi-n vagy.
> Ingyenes fiókkal max. 3 sideloadolt app lehet egyszerre, és heti 10 új App ID.

## Hangerő-kiegyenlítés és link-előnézet
- **Hangerő-kiegyenlítés (ReplayGain-szerű):** a backend (`backend/server/loudness.js`) a háttérben ffmpeg `ebur128` szűrővel megméri minden szám integrált hangosságát (LUFS) és true peak-jét (`tracks.loudness_lufs`, `tracks.true_peak_db`; a régi számokat is bepótolja, újraindítás után folytatja). A track API `loudness` / `peak` mezőt ad. Az app a számot -14 LUFS-ra halkítja (legfeljebb -18 dB; csak halkít, nem erősít, ezért nem torzíthat). Kapcsoló: Beállítások → Hangerő-kiegyenlítés. Az asztali appban is megvan (Beállítások → Lejátszás).
- **Megosztott lista link-előnézettel:** a `/p/<kód>` link az `index.html`-t OpenGraph/Twitter meta adatokkal adja (lista neve, készítő, első számok, 2x2-es borító-mozaik a `/p/<kód>/cover.jpg` címen), így Discordban, iMessage-ben, WhatsAppban stb. szép kártya jelenik meg. Az appban a link megnyitása (`luno://shared/<kód>` a weboldal „Open in Luno” gombjáról, vagy a Könyvtár → Csatlakozás linkkel) a lista borítóját, számait és egy nagy „Mentés a könyvtáramba” gombot mutat.

## Hang: natív Opus + AAC tartalék
A `modules/luno-opus` helyi Expo modul (Swift, **libopus nélkül**) az eredeti `.opus` fájlt játssza közvetlenül:
- `OggOpus.swift`: Ogg lap-demuxer (streaming, tetszőleges darabokban érkező bájtokból) + dekódolás az **Apple saját Opus dekóderével** (AVAudioConverter, `kAudioFormatOpus`),
- `OpusPlayer.swift`: letöltés közben dekódol és AVAudioEngine-nel játszik (a lejátszás az első ~240 ms után indul), tekerés a 20 ms-os csomagok idővonalán (a le nem töltött résznél az adatra vár), zárolt képernyő (lejátszás/szünet/**következő/előző**/tekerés), megszakítások (hívás) és fejhallgató-kihúzás kezelése.
- A katalógus minden fájlja 48 kHz, sztereó, 20 ms-os csomagokkal készül (ellenőrizve); más keretméretnél a modul hibát jelez.

**Tartalék:** ha a modul nincs meg, az eszköz nem tud Opust dekódolni, vagy az Opus motor rendszerszintű hibát jelez, az app azonnal az AAC-ra (`/media/aac/<id>.m4a`, ffmpeg a szerveren) vált, és onnan folytatja ugyanazt a számot. Ez után az adott app-verzió AAC-n marad. A **Beállítások → Natív Opus lejátszás** kapcsolóval kézzel is kikapcsolható; a Beállítások alján látszik, melyik motor fut („Opus” / „AAC”).

**CI önteszt:** a build előtt a workflow lefuttat egy önállóan fordított tesztet (`modules/luno-opus/selftest`): egy 3 mp-es 440 Hz-es Opus fájlt bont és dekódol az Apple dekóderrel, és ellenőrzi a mintaszámot, a hangszintet, a frekvenciát és a tekerés utáni dekódolást. Az eredmény az `opus-selftest-log` artifactban van (a build akkor is elkészül, ha az elbukik – ekkor az AAC tartalék dolgozik).

> A modult Windowson nem lehetett lefordítani / kipróbálni (nincs Xcode). Ha a CI build elbukik a `LunoOpus` pod fordításánál, küldd el az `xcodebuild-log`-ot; addig a modul mappa törlésével (`modules/luno-opus`) az app a régi, AAC-s módon épül.

## Szerver oldali követelmények (fontos!)
Az iOS beépített lejátszója **nem játszik le Ogg Opus** fájlt (ezt a natív Opus modul oldja meg, lásd fent), a tartalék AAC-úthoz viszont a backend `app.js`-ében van egy útvonal: `/media/aac/<id>.m4a`, ami az Opus fájlból **ffmpeg-gel AAC-t készít** (az első lejátszáskor, utána a `storage/aac/` mappából szolgálja ki). Ehhez:
- a **backendet újra kell indítani / telepíteni** a módosított `backend/server/app.js` és `users.js` fájlokkal,
- a szerveren legyen **`ffmpeg`** a PATH-ban (az importer is használja),
- az app a mobil bejelentkezéshez a `Authorization: Bearer <token>` fejlécet használja (`x-luno-token` válaszfejléc a bejelentkezéskor) – ez is a `users.js`-ben van.

Alapértelmezett szerver: `https://tryluno.hu` (`app.json` → `extra.defaultServer`, az appban a **Beállítások → Szerver címe** oldalon is átírható).

## Fejlesztés
```
npm install
npx tsc --noEmit        # típusellenőrzés
npx expo start          # fejlesztői szerver (iPhone-on dev build kell; Expo Go nem tartalmazza az összes natív modult)
```
Felépítés: `src/lib` (API, dalszöveg, i18n), `src/store` (zustand: session, katalógus, könyvtár, lejátszó), `src/components`, `src/screens`, `src/navigation.tsx`.

## Korlátok (jelenlegi állapot)
- Zárolt képernyőn lejátszás/szünet, borító, cím és (natív Opus motorral) a következő/előző gomb is működik; az AAC tartalék motorral a következő/előző nincs a zárolt képernyőn.
- Nincs offline letöltés és helyi fájl import, nincs Discord-állapot (ezek asztali funkciók). A profilkép feltöltése a weboldalon érhető el (Luno Plus, WebP/GIF).
- Új fiók regisztrációja a weboldalon.
