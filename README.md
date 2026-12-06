# Luno – iOS app (React Native / Expo)

A Luno asztali app mobil változata: főoldal (napi mixek, albumok, előadók, listák), keresés, könyvtár (kedvelések, saját listák, mentések), teljes képernyős lejátszó **szavanként szinkronizált dalszöveggel**, sor, keverés/ismétlés, háttérben és zárolt képernyőn is szóló lejátszás.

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

## Szerver oldali követelmények (fontos!)
Az iOS **nem játszik le Ogg Opus** fájlt, a Luno katalógusa pedig azt tárolja. Ezért a backend `app.js`-e kapott egy új útvonalat: `/media/aac/<id>.m4a`, ami az Opus fájlból **ffmpeg-gel AAC-t készít** (az első lejátszáskor, utána a `storage/aac/` mappából szolgálja ki). Ehhez:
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
- Zárolt képernyőn lejátszás/szünet, borító és cím látszik; a következő/előző gombok a zárolt képernyőn még nincsenek bekötve.
- Nincs offline letöltés és helyi fájl import, nincs Jam / Discord (ezek asztali funkciók).
- Új fiók regisztrációja a weboldalon.
