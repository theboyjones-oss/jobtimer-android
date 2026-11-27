# JobTimer — Android app

Native Android app (WebView) for [jobtimer.org](https://jobtimer.org). It loads the live site, so every update you publish to jobtimer.org reaches the app automatically. There's no need to rebuild the APK for web changes.

**Latest APK (installs over the previous version):**
https://github.com/theboyjones-oss/jobtimer-android/releases/latest/download/JobTimer.apk

**Play Store bundle:** https://github.com/theboyjones-oss/jobtimer-android/releases/latest/download/JobTimer.aab

## Build (GitHub Actions)
1. Repository secret **KEYSTORE_PASSWORD** (Settings → Secrets and variables → Actions) must hold the signing-key password.
2. Every push to `main` builds a signed `JobTimer.apk` and `JobTimer.aab` and publishes them as the latest release. You can also run **Build APK** by hand from the Actions tab.
3. For every new release, bump `versionCode` (and `versionName` if you like) in `app/build.gradle.kts`. Android and Play need a higher `versionCode` to treat a build as an update.

## What the app adds on top of the website
- **Works offline:** the app saves the JobTimer page plus the libraries it uses (Firebase, ZXing scanner, Google Fonts) every time it loads online. With no signal it opens from that saved copy. Your data stays in the app's own local storage, and Firebase sync carries on when you're back online.
- **Barcode scanner:** asks for camera permission the first time you scan, then hands the camera to the in-page ZXing scanner.
- **CSV / TXT export:** opens Android's *Save as* dialog (save to Downloads, Drive and so on).
- **Print weekly report:** opens Android printing, where you can print or *Save as PDF*.
- **Status/navigation bars** follow the active theme colour.
- **Back button:** closes the top popup first (scanner, guide, summaries, confirm dialogs). With nothing open, it sends the app to the background, and timers keep running.
- **Hidden in the app:** the *Install app* button and *Continue with Google*. Google blocks its sign-in inside apps, so username/password sign-in is used.
- Links to other sites (e.g. Buy Me a Coffee) open in your normal browser.

## Signing
Releases are signed with `app/jobtimer-release.jks` (alias `jobtimer`). Its password exists only in the `KEYSTORE_PASSWORD` secret. Keep a copy of that password somewhere safe: the same key lets new builds install over old ones, and it is your **upload key** for Google Play (enrol in Play App Signing when you create the listing).

Package name: `org.jobtimer.app`
