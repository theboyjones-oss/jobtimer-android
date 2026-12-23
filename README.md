# JobTimer — Android app

Standalone Android app for JobTimer. The whole app is packaged inside the APK: it doesn't depend on jobtimer.org being up, and it works fully offline from the first launch. Only cloud sync and Google sign-in use the internet.

**Latest APK (installs over the previous version):**
https://github.com/theboyjones-oss/jobtimer-android/releases/latest/download/JobTimer.apk

**Play Store bundle:** https://github.com/theboyjones-oss/jobtimer-android/releases/latest/download/JobTimer.aab


## Where JobTimer's code lives
`app/src/main/assets/www/index.html` is **the** JobTimer page. JobTimer is now app-only: the website is no longer kept in step, so this file can be changed freely.
- To change JobTimer: edit that file, bump `versionCode` in `app/build.gradle.kts`, push. GitHub builds the new APK.
- `assets/www/lib/`: Firebase 10.12.2 (app/auth/firestore compat) and ZXing 0.23.0, bundled from npm.
- `assets/www/fonts/`: Sora, Inter, JetBrains Mono, Lora, Oswald and IBM Plex Sans (Fontsource, latin + latin-ext), replacing Google Fonts.
- Inside the app the page is still presented as `https://jobtimer.org/`, and the CDN addresses in the HTML are answered from these bundled copies (`BundledSite.java`). That keeps on-phone data, sign-in and the Firebase setup unchanged, and means the HTML needs no app-specific edits.

## Build (GitHub Actions)
1. Repository secret **KEYSTORE_PASSWORD** (Settings → Secrets and variables → Actions) must hold the signing-key password.
2. Every push to `main` builds a signed `JobTimer.apk` and `JobTimer.aab` and publishes them as the latest release. You can also run **Build APK** by hand from the Actions tab.
3. For every new release, bump `versionCode` (and `versionName` if you like) in `app/build.gradle.kts`. Android and Play need a higher `versionCode` to treat a build as an update.

## App layout & Midnight theme (app only)
`assets/www/app/app.css` + `app.js` are layered onto the page by the app (`BundledSite.HEAD_INJECT/BODY_INJECT`), so the website's `index.html` stays unchanged.
- **Tab layout on every theme** (`html.jt-tabs`), opening on Estimator each launch:
  - **Estimator:** Daily Target card, Job details & estimator, Shift/Week done, Running total, NPT, Calculator.
  - **Timer:** Live Tracking dial + Machine Setup Timer.
  - **Presets**
  - **Analytics:** Weekly hours, History & exports, settings.
  - The new screens use each theme's own colours, cards and buttons.
- **Live Tracking dial** drives the existing Part Stopwatch (Start/Pause/Reset, parts timed, hourly output). *Next Part* adds a part, *Log Rejects* jumps to the rejects box, and *Est. Finish* = now + the estimator's total.
- **Presets:** lists saved presets. Tap to load, ✎ to edit, ✕ twice to delete.
- **Designer themes** (`app/themes.css`, `html.jt-app` + `html.jt-th-<name>`): Aurora Glass, Carbon Neon, Liquid Chrome, Ember and Arctic Bento, listed with Midnight under *App themes* in the picker. Each has light and dark modes: the sun/moon button switches to the theme's opposite mode (`html.jt-alt`, saved per theme as `jt_mode_<name>`). Aurora, Carbon and Ember start dark; Chrome and Bento start light. Their fonts (Space Grotesk, Manrope, Outfit, Inter Tight) are bundled in `assets/www/fonts`.
- **Scan job sheet** (`app/sheetscan.js` + `MainActivity.readJobSheet`): a button in Job Details takes or picks a photo. ML Kit text recognition and barcode scanning (bundled models, offline) read it on the phone, `parseJobSheet()` works out the job, and the user picks the operation. Job title ← description, job no ← Job-Suffix, op ← chosen op, hours/part ← its Run Time (setup ignored), parts ← Qty, notes ← part + revision. The parser is plain JS and is tested against a real sheet photo.
- **Help-bubble tour** (`app/tour.css` + `app/tour.js`, trial feature): 11 spotlight tips that run once on first launch (`jt_tour_done_v1`), replayable from Analytics → Quick tour; Back closes it. **To remove:** delete those two files and their two marked lines in `BundledSite.java`.
- **User Guide** (? button): the app adds an "Android App at a Glance" card, "In the app" notes on sections 2, 7, 9 and 10, new sections 11–17 (tabs, Live Tracking, Presets, Midnight, widget, Google sign-in, offline/exports/printing) and quick-jump buttons for them. They're re-added automatically when the language changes (English only).
- **Midnight** (`html.jt-mn`) is the app's default theme. Its sun/moon button switches between Midnight dark (default) and light (`html.jt-mn-light`), saved separately from the page's own light/dark setting, which the other six themes keep using.

## What the app adds on top of the website
- **Works offline:** everything is inside the app, so it opens instantly with or without signal. Firebase sync catches up when you're back online.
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

## Version 3.0: app-only features

| Feature | Where |
|---|---|
| Timer saved across restarts; hooks for the app | `index.html` stopwatch block (`window.JTStopwatch`, key `jt_stopwatch_v1`) |
| Timer notification with Pause/Resume, estimate-up alert, shift-end reminder | `TimerStore`, `TimerCenter`, `TimerReceiver`, `AppSettings` |
| Timer widget (timer, today vs target, Start/Pause) | `TimerWidget`, `res/layout/widget_timer.xml` |
| In-app updates from GitHub releases | `Updater` (+ `REQUEST_INSTALL_PACKAGES`) |
| Weekly backup to Downloads/JobTimer, share, restore | `Backup`, `native.js` |
| Live barcode scanner (CameraX + ML Kit); op Fast Entry codes | `BarcodeScanActivity`, `sheetscan.js` (`__jtSheetBarcode`) |
| Op timer, actual vs estimate log + report/CSV | `sheetscan.js` (keys `jt_op_log_v1`, `jt_sheet_library_v1`) |
| Glove mode, haptics | `native.js`, `Haptics`, `app.css` (`html.jt-glove`) |
| App settings card (Analytics tab) | `native.js` |

The website's PWA leftovers (service worker registration, manifest, install button) and the ZXing scanner were removed.
Work in progress can be pushed to the `dev` branch: `check.yml` compiles it without publishing a release.
