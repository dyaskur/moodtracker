# 18 Install and polish

After this task the app installs like a native one and is ready for daily use. This finishes the MVP.

## Install

- On Android and desktop Chrome, keep the `beforeinstallprompt` event and call its `prompt()` from "Install the app" in Settings.
- iPhones have no such event. The same row opens a sheet with two steps: tap Share, then "Add to Home Screen".
- Hide the row when the app already runs from the Home Screen: `matchMedia('(display-mode: standalone)').matches`.
- After the third logged day, show the same offer once as a small card on the calendar, with a × to dismiss it for good.
- After the first saved day, call `navigator.storage.persist()`.
- Add `"shortcuts": [{ "name": "Log today", "url": "/?log" }]` to the manifest. On Android, a long press on the app icon then leads straight to the question.

Installing matters most on iPhone. In Safari, [a website's data is deleted after seven days of browsing without a visit to it](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Apps on the Home Screen keep theirs.

## Try it on a phone

Service workers need HTTPS. Upload the `build` folder to any static host, such as Cloudflare Pages or Netlify, and open that address. For Android there is a way without a host: run `npm run preview`, then `adb reverse tcp:4173 tcp:4173`, and open `http://localhost:4173` on the phone.

## Check every screen

- With an empty app, with one day, and with ten years of sample days.
- At 320 px and 390 px wide, on a tablet, and with the phone's largest text size.
- With the keyboard only, and once with VoiceOver or TalkBack.
- In light and dark, with "reduce motion" on and off.
- Next to the notch and the home bar, with nothing hidden behind them.
- Open over midnight: the today ring moves to the new day.

## Done when

- [ ] On a real iPhone and a real Android phone: installed, opened in airplane mode, a day logged, closed and reopened, and the day is there.
- [ ] With 3,650 sample days, the built app shows the calendar within a second on a mid-range phone.
- [ ] Lighthouse gives accessibility 100 on the calendar, entry and report pages.
- [ ] Filling the storage (DevTools, Application, Storage, custom quota) and logging a day shows the "not saved" banner.
- [ ] `npm run check` and `npm test` pass.
