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
- **Opens instantly, works offline:** the app keeps a saved copy of the JobTimer page and the libraries it uses (Firebase, ZXing scanner, Google Fonts). It always opens from that copy straight away, and downloads the latest site in the background for next time, so a slow web host can't hold it up. Site updates therefore show from the *next* launch after they're published. With no signal it works from the saved copy, and Firebase sync carries on when you're back online.
- **Barcode scanner:** asks for camera permission the first time you scan, then hands the camera to the in-page ZXing scanner.
- **CSV / TXT export:** opens Android's *Save as* dialog (save to Downloads, Drive and so on).
- **Print weekly report:** opens Android printing, where you can print or *Save as PDF*.
- **Status/navigation bars** follow the active theme colour.
- **Back button:** closes the top popup first (scanner, guide, summaries, confirm dialogs). With nothing open, it sends the app to the background, and timers keep running.
- **Google sign-in:** uses Android's own Google account picker (Google blocks its web sign-in inside apps), then signs in to the same Firebase account as on the website.
- **Hidden in the app:** the *Install app* button.
- **Home-screen widget (Job estimator):** a slim full-width bar (4×1, resizable) showing the current job, its estimate and a **+ Add** button. Tap the job details to open a small pop-up for typing job title/number/op, hours per part and parts; *Save* keeps them, *+ Add to total* opens JobTimer and adds the job to today. Changes made in the app show on the widget straight away.
- Links to other sites (e.g. Buy Me a Coffee) open in your normal browser.

## Signing
Releases are signed with `app/jobtimer-release.jks` (alias `jobtimer`). Its password exists only in the `KEYSTORE_PASSWORD` secret. Keep a copy of that password somewhere safe: the same key lets new builds install over old ones, and it is your **upload key** for Google Play (enrol in Play App Signing when you create the listing).

Package name: `org.jobtimer.app`

## Google sign-in setup
At sign-in time the app looks up the Google client ID from whichever Firebase project jobtimer.org is configured with, so switching projects doesn't need a rebuild. Google only allows native sign-in for registered apps, so in that Firebase project go to Project settings → **Add app → Android**:
- Package name: `org.jobtimer.app`
- SHA-1: `2A:E1:9B:31:46:EF:8F:39:DF:1D:02:53:F0:14:60:67:82:13:26:76`
- (optional) SHA-256: `1F:47:99:EB:51:DA:1C:CC:0E:88:BE:FD:E9:E3:DD:DC:AB:40:FC:6D:46:8D:94:5A:E7:6B:69:0E:C1:F0:5D:3E`

You don't need the `google-services.json` file.
**Play Store:** once Play App Signing is on, also add the SHA-1 of Google's *app signing key* (Play Console → Test and release → App integrity).
