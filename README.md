# StarMood

A mood tracker and journal for people who live with bipolar disorder, depression, PTSD or anxiety, and for anyone who wants to see what their good and bad days have in common. Logging a day takes a few taps, and it works without internet.

**Open it at [starmood.gj.lc](https://starmood.gj.lc)**, on a phone or a computer. You don't need an account, and Settings has "Install the app" where the browser allows it.

| Calendar | One day | Report |
| --- | --- | --- |
| <img src="docs/images/calendar.png" width="250" alt="A month with a bean for the mood of each day, and a card with what was logged on one of them"> | <img src="docs/images/entry.png" width="250" alt="The page of one day, with its mood, goals, and highs and lows"> | <img src="docs/images/report.png" width="250" alt="The daily chart, with highs, lows, sleep, exercise, steps and medications under each other"> |

## What it helps with

- **See highs and lows apart.** One day can have both, so the strongest elevated, depressed, irritable and anxious level each get their own mark. A day that was high and low at the same time can be marked as mixed.
- **Spot patterns.** One chart puts mood swings, sleep, medications and symptoms under each other, so you can see what came before a bad week.
- **Remember your medications.** Every dose is one tap, and the report shows the days when some were missed and when a dose changed.
- **Prepare for an appointment.** Pick the last 14, 30 or 90 days, or your own dates, and print the report or save it as PDF. You can also export the days as a spreadsheet, so you don't have to tell the past weeks from memory.
- **Keep a journal.** Add a note with a title and tags, and up to three photos, and find the day again by searching. Six questions help when you don't know where to start.
- **Find a calmer moment.** Open Calm & support for an optional breathing guide, an offline personal safety plan included in backups, and country-labeled help contacts. Calling and online support still need a connection.

## What you can do

**Log a day**

- Pick one of five moods, and tap icons for symptoms, emotions, people, hobbies, weather and more
- Record how long you slept, or when, and your medications, exercise and steps
- Start with a short page: what you use less waits under "Log more"
- Set goals, such as a walk three times a week
- Add a one-time or repeating task in Daily Goals. Tap its circle to check it off. Optional reminders appear while the app is open, and on Android also in the background.
- Write the note in a sans or serif font, use simple Markdown such as `**bold**` and `- lists`, and preview the result

**Look back**

- Browse the month as a calendar, and filter it by a mood or an icon
- Read the monthly report: daily chart, sleep, mood flow, and the icons of your best and worst days
- Get the same report for any days up to a year, such as the ones since your last appointment
- See the whole year in the annual report
- Share the month as a picture that shows only the moods

**Make it yours**

- Choose what you track, and add, rename, hide or reorder blocks and icons
- Add rows of your own to "Highs & lows", such as energy, and rename the ones that are there
- Pick a mood theme (stars, beans, Sky, Garden and more), an app color, and light or dark mode
- Turn on a PIN lock
- Use the app in English or Indonesian; it starts in the language of your phone

## Your data

Everything you log stays on the device you use, unless you turn on cloud sync. Without it, another browser, device or web address starts empty, and clearing the browser's data deletes the journal. **Make a backup now and then** in Settings, under "Backup & export". The file includes the photos, and you can restore it on another device.

The PIN keeps curious people out of the app, but it doesn't encrypt the days or the backup file.

**Cloud sync is optional.** Sign in with Google in Settings to keep the same journal on several devices. Logging still works offline. A device that already has days is combined with the journal in your account: you see how many days are on each side first, and can undo it on that device for 30 days. If two devices change the same day, you see what differs and choose, or combine both.

In a browser, reminders appear only while the app is open. The Android app also reminds you in the background; see [Android notifications](docs/android-notifications.md).

## Development

It is a SvelteKit app without a server: every page is a static file, and the days are stored in IndexedDB through Dexie. You need Node 24, and Google Chrome for the browser tests.

```sh
npm ci
npm ci --prefix cloud # dependencies for the local sync tests
npm run dev        # start it; Settings then has a button that fills in 120 sample days
npm run check      # types
npm test           # unit tests, then the browser tests on a real build
npm run build      # the finished site, in build/
npm run preview    # open that build, with offline use
```

[docs/PLAN.md](docs/PLAN.md) explains the design, the rules the code follows and where everything is. Each feature has its own file in [docs/tasks](docs/tasks).

Optional cloud sync connects the PWA to [`cloud/`](cloud/README.md), using Workers, D1 and R2 instead of Dexie Cloud. Its API, Google login and two-device sync can be tested locally. Production sync stays hidden unless `VITE_CLOUD_SYNC=true` and requires a deployed API. Normal offline app development and automated tests need no cloud account or credentials.

## Previews and releases

The [CI workflow](.github/workflows/ci.yml) tests every pull request, puts it online at `https://pr-NUMBER.moodtracker-39h.pages.dev`, and comments with screenshots of every screen next to the ones of `main`. One from a fork is only tested, because GitHub gives forks no secrets. A push to `main` is tested the same way and then goes live at https://starmood.gj.lc.

It needs two repository secrets: `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` with the permission to edit Cloudflare Pages.

To deploy from your own computer, log in with the Cloudflare account that has the site:

```sh
npx wrangler login
npm run build
scripts/deploy.sh build moodtracker main
```

## Mobile apps

See [Home Screen check-in](docs/home-widgets.md) for the Android and iOS builds and widget tests.
