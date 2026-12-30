# Wear OS companion

Build the web bundle with `npm run mobile:sync`, then run
`./gradlew :app:assembleDebug :wear:assembleDebug` in `android` with JDK 21 and Android SDK 36.
Install the app APK on the Android phone and the wear APK on the paired Wear OS 3+ watch.
Use the same signing key and application ID on both. These are separate installs.
For a watch connected through wireless debugging, run
`adb -s WATCH_SERIAL install -r wear/build/outputs/apk/debug/wear-debug.apk` from `android`.

## Using the watch

1. Open MoodTracker on the phone, finish onboarding and enable **Settings → Wear OS**.
2. Open MoodTracker on the watch. Tap a bean and confirm, or tap a goal to change its check mark.
3. Open and unlock the phone app. It checks on foreground entry and every 15 seconds while active.
   The watch shows **Waiting for phone** while changes are queued. The phone handles optional cloud sync.
4. The Tile and short-text complication open the app without displaying journal data.

The watch uses its system language (English or Indonesian). It can log a mood offline after first setup.
Goals require a snapshot for the current day. Open the phone app after midnight to refresh them.

## Privacy and delivery

Enabling sharing sends today's goal names, emoji, IDs, completion flags and logged status to paired watches.
**Settings → Home Screen widget → Show today's mood** controls inclusion of the mood value.
The phone PIN does not lock the watch. Use a watch screen lock. The watch retains the last snapshot
until it receives a replacement. Turning sharing off publishes an empty snapshot and invalidates
unsynced actions. Re-enabling creates a new channel. The watch sends the selected mood even when
display is hidden. No notes, photos, cloud credentials or full journal are sent.

Play services stores one DataItem per action. The phone applies absolute values to the original
local date and tracks the newest processed watch timestamp per date and field. It skips unavailable
goals, obsolete channels and malformed actions. Failed writes remain queued. A delayed action may
replace a phone edit to the same field, so let pending actions finish before editing it on the phone.

## Paired-device checks before release

- Check round and square layouts, both languages, large text, Tile and complication launch.
- Disconnect the watch, save a mood and change a goal twice. Restart the watch app, reconnect,
  then unlock the phone. Verify the last values, existing notes and other goals.
- Cross midnight while disconnected. Verify yesterday's mood stays on yesterday.
- Test a locked phone, the visibility switch and disabling sharing while offline.
