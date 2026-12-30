# Release for Google Play

`npm run android:release` runs the Android tests and, only if they pass, builds the two signed bundles that Play asks for. It removes the earlier bundles first. It needs JDK 21, Android SDK 36 (`ANDROID_HOME`) and the upload key.

| Bundle | Upload to |
| --- | --- |
| `android/app/build/outputs/bundle/release/app-release.aab` | The phone tracks |
| `android/wear/build/outputs/bundle/release/wear-release.aab` | The Wear OS tracks of the same app |

Raise `appVersionCode` in `android/variables.gradle` before every upload, and `appVersionName` when people should see a new version. The watch gets the same number plus 10000, because one listing can't hold a number twice.

## The upload key

The key and its password are never in the repository. The build reads them from `~/.mood-signing/keystore.properties`, or from the file named in `MOOD_SIGNING`:

```properties
storeFile=/path/to/upload.p12
storePassword=…
keyAlias=upload
```

In the password, write a backslash before each `\`: the file would drop a single one. Without that file a release build stops. Debug builds don't need it.

**Keep a copy of the whole folder in a password manager or another safe place.** Anyone who has both files can sign uploads for this app, though they also need access to Play Console to publish them. Turn on Play App Signing when you create the app: Google then keeps the key that phones check, and the account owner can ask for a new upload key if this one is lost.

To make a new one:

```sh
mkdir -p -m 700 ~/.mood-signing
keytool -genkeypair -keystore ~/.mood-signing/upload.p12 -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=MoodTracker"
```

## First upload

1. Create the app in Play Console and accept Play App Signing.
2. Upload the phone bundle to **Internal testing** and add yourself as a tester.
3. Add the Wear OS form factor under Advanced settings, then upload the watch bundle to its own track.
4. Copy the SHA-1 of the **app signing key** from Play Console into an Android OAuth client, as described in [Google login on Android](../cloud/README.md#google-login-on-android). Without it the Play version signs in through the browser.
5. Make the products in [Paid cloud sync](paid-sync.md).

**A phone with a test APK can't update to the Play version**, because the two are signed with different keys. Make a backup in the app first, uninstall, install from Play and restore the backup. Uninstalling deletes the journal on that phone.

## Before the public release

- The Data safety and Health apps forms, described below
- The browser's way back into the app through verified App Links instead of `lc.gj.moodtracker://`. They need the SHA-256 of Google's app signing key, shown in Play Console after the first upload
- The login token kept out of Android backups
- The checks on real devices in [Home Screen check-in](home-widgets.md), [Wear OS](wear-os.md) and [Android notifications](android-notifications.md)

## Privacy policy and account deletion

Both pages are plain files in `static/`, in English and Indonesian, and go live when the website does. Change them together with the app: what they say has to stay true, and so does the date on the policy.

| Play Console asks for | Address |
| --- | --- |
| Privacy policy | `https://moodtracker.gj.lc/privacy` |
| Account deletion | `https://moodtracker.gj.lc/delete-account` |

For the Data safety form, everything below is collected only with cloud sync, so it is optional, and it is used for app functionality and account management. Nothing is used for ads or analytics.

| Data | Collected |
| --- | --- |
| Email address, user IDs | Yes |
| Health info, fitness info | Yes |
| Photos | Yes |
| Other user-generated content (notes, goals, safety plan) | Yes |
| Purchase history | Yes, with paid plans |
| Encrypted in transit | Yes |
| People can ask for deletion | Yes |

Check the answers against the form's own definitions before sending it. Cloudflare works for us as a service provider, which the form doesn't count as sharing.
