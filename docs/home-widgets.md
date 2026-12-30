# Home Screen check-in

Install the native app and open it once. On Android, open Settings in the app, then Home Screen widget, then Add widget. Or hold an empty area of the Home screen, choose Widgets, then MoodTracker. On iPhone and iPad, touch and hold an empty area of the Home Screen until the apps jiggle, tap Edit or +, choose Add Widget, search for MoodTracker, and add the medium widget (Settings → Home Screen widget shows the same steps).

Tap a bean to review today's mood. Unlock the app if prompted. Save opens today's entry and keeps the rest of the day intact. Cancel makes no changes. On both Android and iOS, the widget shows when today is logged and returns to the question at local midnight. Settings → Home Screen widget → Show today's mood chooses whether it also shows which mood (fading the other beans) or only "Logged today ✓"; until someone chooses, it shows the mood only without a PIN. The app gives the widget today's date and that mood, nothing else, and the choice stays on the device. On iOS, the app and widget extension share those two values through the `group.lc.gj.moodtracker` App Group and reload WidgetKit timelines when they change. The widget uses the classic beans and the device language (English or Indonesian). The confirmation uses the app language.

## Build

Run `npm ci` and `npm run mobile:sync` from the repository root. Repeat the sync after web changes. The native build bundles the static app without registering the web service worker. Use `npm run build` for web deployment.

- Android requires JDK 21 and Android SDK 36. Set ANDROID_HOME and run `cd android && ./gradlew assembleDebug`. Install `app/build/outputs/apk/debug/app-debug.apk` for testing.
- On a Mac with Xcode (make sure `xcode-select -p` points to `/Applications/Xcode.app/Contents/Developer` and an iOS Simulator runtime is installed):
  - Simulator build without signing: `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build`.
  - Running on your own iPhone or iPad: run `npx cap open ios`, select your Apple Developer Signing Team under Signing & Capabilities for **both** the `App` and `MoodWidget` targets, and confirm that the App Groups capability (`group.lc.gj.moodtracker`) is enabled on both targets (if you change the provisional bundle IDs, update the App Group identifier in `App.entitlements`, `MoodWidget.entitlements`, `HomeWidgetPlugin.swift`, and `MoodWidget.swift` to match). Build and run `App`; `MoodWidget.appex` is embedded by the `App` target.
- The provisional bundle IDs are `lc.gj.moodtracker` and `lc.gj.moodtracker.widget`. Verify ownership before distribution. Release signing and store submission are separate.

The native app uses its own local database. The website's existing entries do not appear automatically. Sign in with Google in Settings to sync with the website. Login opens in the device's system browser sheet and returns to the app; `cloud/README.md` describes the exchange. The app always uses the API of `https://moodtracker.gj.lc`.

## Device checks

1. With the app closed, tap each bean and verify the scale runs from great to awful. Cancel and verify no entry was created.
2. With the app open on a past date, tap a bean and confirm. Check that only today's mood changes. Repeat the same mood to verify it stays selected.
3. Lock the app and tap a different bean. Verify the confirmation appears only after unlock and shows the previous mood. Cancel and reopen.
4. Check all three widget states ("How was your day?", "Today: good" with other beans faded, and "Logged today ✓" when "Show today's mood" is off), both in English and Indonesian, and verify it resets after local midnight.
5. Sign in with Google from the welcome screen and from Settings, also after cancelling once. Connect the journal and check that an entry and a photo reach the website. Then disconnect.
6. Try airplane mode, dark mode, Indonesian labels, portrait and landscape (and iPad Split View), photo picking, and an app restart after saving. Check that the entry persists.
