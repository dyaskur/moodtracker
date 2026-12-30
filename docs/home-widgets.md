# Home Screen check-in

Install the native app and open it once. On Android, open Settings in the app, then Home Screen widget, then Add widget. Or hold an empty area of the Home screen, choose Widgets, then StarMood. On iPhone, edit the Home Screen and add the medium StarMood widget.

Tap a bean to review today's mood. Unlock the app if prompted. Save opens today's entry and keeps the rest of the day intact. Cancel makes no changes. On Android, the widget shows when today is logged. Settings → Home Screen widget → Show today's mood chooses whether it also shows which mood; until someone chooses, it does so only without a PIN. The app gives the widget today's date and that mood, nothing else, and the choice stays on the phone. On iPhone the widget always asks. It uses the classic beans and the device language (English or Indonesian). The confirmation uses the app language.

## Build

Run `npm ci` and `npm run mobile:sync` from the repository root. Repeat the sync after web changes. The native build bundles the static app without registering the web service worker. Use `npm run build` for web deployment.

- Android requires JDK 21 and Android SDK 36. Set ANDROID_HOME and run `cd android && ./gradlew assembleDebug`. Install `app/build/outputs/apk/debug/app-debug.apk` for testing.
- On a Mac with Xcode, run `npx cap open ios`. Select a signing team for App and MoodWidget. Build and run App. The extension is embedded by the App target.
- The provisional bundle IDs are `com.yaskur.moodtracker` and `com.yaskur.moodtracker.widget`. Verify ownership before distribution. Release signing and store submission are separate.

The native app uses its own local database. The website's existing entries do not appear automatically. Sign in with Google in Settings to sync with the website. On Android, Google's own account picker opens in the app. Where that isn't possible, and on iOS, login opens in the phone's browser and returns to the app; `cloud/README.md` describes the exchange. The app always uses the API of `https://starmood.gj.lc`.

## Device checks

1. With the app closed, tap each bean and verify the scale runs from great to awful. Cancel and verify no entry was created.
2. With the app open on a past date, tap a bean and confirm. Check that only today's mood changes. Repeat the same mood to verify it stays selected.
3. Lock the app and tap a different bean. Verify the confirmation appears only after unlock and shows the previous mood. Cancel and reopen.
4. Sign in with Google from the welcome screen and from Settings, also after cancelling once. Connect the journal and check that an entry and a photo reach the website. Then disconnect.
5. Try airplane mode, Indonesian labels, and an app restart after saving. Check that the entry persists.
