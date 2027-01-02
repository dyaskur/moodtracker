# Home Screen check-in

Install the native app and open it once. On Android, open Settings in the app, then Home Screen widget, and choose Add next to any widget. Or hold an empty area of the Home screen, choose Widgets, then StarMood. Five Android widgets are available:

- **Mood check-in (4×1)** — tap any of the five mood beans to check in (resizable vertically).
- **Mood badge (1×1 or 2×1)** — compact tile showing today's mood bean or a prompt to check in.
- **Daily goals (4×2)** — view and check off today's daily goals directly on the Home Screen; pending toggles sync into the journal once the app is opened and unlocked.
- **Mood history (4×1 or 4×2+)** — shows the last 7 days in one row, or expands to a 28-day grid when resized taller; tap any day to open it.
- **Quick log (4×1 or 2×2)** — jump straight to logging mood, meds, sleep, or today's note.

On iPhone, edit the Home Screen and add the medium StarMood widget.

Tap a bean to review today's mood. Unlock the app if prompted. Save opens today's entry and keeps the rest of the day intact. Cancel makes no changes. On Android, the app shares today's logged status, today's scheduled daily goals (names, emojis, completion), 28 days of history, and your chosen mood theme, app colour, and light/dark palette locally with the widgets; Settings → Home Screen widget → Show today's mood controls whether mood values are included (until someone chooses, they are shown only without a PIN). In system theme mode, Android 12+ updates widget card, chip, and text colours immediately when the phone switches between light and dark mode (generated checkmark/prompt icons and Android 11 and below refresh on the next widget update or app open). Turning mood visibility off hides mood values, while daily goals and which days were logged remain visible on widgets that show them. The choice stays on the phone. On iPhone the widget always asks and uses the star icons. The confirmation uses the app language.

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
