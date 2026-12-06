# DayDash — Android APK

- App source (HTML/CSS/JS): `www/`  ← **only edit here**
- Android wrapper (WebView): `android/`
- GitHub Actions copies `www/` into the app and builds the APK automatically.

## Build (GitHub)
1. Push everything to a GitHub repo (branch `main`).
2. Actions tab → "Build DayDash Android APK" → Run workflow (also runs on every push).
3. Open the finished run → Artifacts → `DayDash-debug-apk` → download, unzip, install `app-debug.apk`.

## Build on a PC (Android Studio)
Copy `www/*` into `android/app/src/main/assets/public/`, open `android/`, then Build → Build APK(s).

## Notes
- Debug APK installs as `com.ahshohag.daydash.debug`.
- Backups / CSV exports are saved to the phone's Downloads folder.
