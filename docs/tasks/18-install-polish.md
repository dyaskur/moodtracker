# 18 Install and polish

After this task the app installs like a native one and is ready for daily use. This finishes the MVP.

## Install

- On Android and desktop Chrome, keep the `beforeinstallprompt` event and call its `prompt()` from "Install the app" in Settings. It works once, and Chrome sends a new one when it is ready to ask again. Until then, and in browsers without the event, the row opens a sheet that points to the browser's menu.
- iPhones have no such event. The same row opens a sheet with two steps: tap Share, then "Add to Home Screen".
- Hide the row when the app already runs from the Home Screen: `matchMedia('(display-mode: standalone)').matches`.
- After the third logged day, show the same offer as a small card on the calendar, with a × to dismiss it for good. Show it only if the browser is known to be able to install.
- On an iPhone, show that card from the start, on the welcome screen too. A Home Screen app there [gets the cookies of the browser and no other data](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/), so days logged before installing only move along with a [backup file](20-export-import.md). Once there are days, the card and the sheet say so.
- From the first saved day on, call `navigator.storage.persist()` at every start. Chrome decides by itself and may say yes later, for example once the app is installed.
- Add `"shortcuts": [{ "name": "Log today", "url": "/?log" }]` to the manifest. On Android, a long press on the app icon then leads straight to the question.

Installing matters most on iPhone. In Safari, [a website's data is deleted after seven days of browsing without a visit to it](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Apps on the Home Screen keep theirs.

## Try it on a phone

Service workers need HTTPS. Every pull request from a branch of this repository gets such an address from CI, `https://pr-NUMBER.moodtracker-39h.pages.dev`, and `main` is at https://moodtracker.gj.lc. Each address keeps its own days. For Android there is a way without a host: run `npm run preview`, then `adb reverse tcp:4173 tcp:4173`, and open `http://localhost:4173` on the phone.

## Check every screen

- With an empty app, with one day, and with ten years of sample days.
- At 320 px and 390 px wide, on a tablet, and with the phone's largest text size.
- With the keyboard only, and once with VoiceOver or TalkBack.
- In light and dark, with "reduce motion" on and off.
- Next to the notch and the home bar, with nothing hidden behind them.
- Open over midnight: the today ring moves to the new day.

## Large text

`<meta name="text-scale">` in `app.html` makes the app follow the phone's text size on Android, in Chrome 146 and later. [Safari doesn't support it](https://caniuse.com/mdn-html_elements_meta_name_text-scale), so on an iPhone the text keeps its size for now. An `em` in a media query is that size too, so a 390 px phone is 24em wide, and 12em with text twice as large. Below 17em the icons go from five to three in a row, the report boxes from three to two, and in Highs & lows the name stands above its circles. Below 11em, a 320 px phone with text twice as large, two icons fit in a row. Labels that can't wrap, such as the tab bar, the weekdays and the Mood Bar percentages, stop growing at a share of the screen's width.

## Done when

The first two need a real phone. On a computer with the processor slowed down six times, the calendar showed 3,650 days in about 0.4 seconds.

- [ ] On a real iPhone and a real Android phone: installed, opened in airplane mode, a day logged, closed and reopened, and the day is there.
- [ ] With 3,650 sample days, the built app shows the calendar within a second on a mid-range phone.
- [x] Lighthouse gives accessibility 100 on the calendar, entry and report pages.
- [x] Filling the storage (DevTools, Application, Storage, custom quota) and logging a day shows the "not saved" banner.
- [x] `npm run check` and `npm test` pass.
