# Floatopia Staff app (Android)

The staff dashboard (`/staff`) can be used as a phone app in two ways. Both open the same live staff page, so there is nothing extra to update when the website changes.

## 1. Install from Chrome (easiest)

The staff page has a web app manifest (`public/staff-app.webmanifest`), icons (`public/assets/app/`) and a small service worker (`public/staff-sw.js`, scope `/staff`).
On Android, open `https://www.floatopia-wave.online/staff` in Chrome and tap **Install app** (on the page, or in Chrome's ⋮ menu).
The service worker never caches bookings; it only shows a "No internet connection" screen when offline.

## 2. APK file (sideload, or Google Play later)

`android/` is a Trusted Web Activity (androidbrowserhelper): an Android app that opens the staff page full screen using Chrome.

- `.github/workflows/android-app.yml` builds an **unsigned** APK on every change to `android/` and attaches it to a pre-release.
- The APK is signed outside GitHub with the owner's key (kept in the project files, never in this repo; this repo is public).
- `public/.well-known/assetlinks.json` holds that key's SHA-256 fingerprint. It is what lets the app hide the browser address bar.
  If the key ever changes, update the fingerprint there too.
- The signed APK is published at `/downloads/floatopia-staff.apk`.

To release an update: bump `versionCode` and `versionName` in `android/app/build.gradle`, let the workflow build it, sign the new unsigned APK with the same key, and replace `public/downloads/floatopia-staff.apk`.
App icons come from `node scripts/make-app-icons.mjs`.
