# 19 More from DailyBean

These come after the MVP, and none of them needs a server. Each part is a commit of its own.

New blocks on the entry page are only added to the list in `src/lib/seed.ts`. `load()` puts a special block that the device doesn't have yet next to its neighbour from that list, in memory. Saved days and blocks stay as they are, and the new block reaches the disk with the next change on `/customize`.

## 1 Goals

"Log *wash face* 3 times a week", as in [dailybean-entry.jpg](../ref/dailybean-entry.jpg).

- The `goals` table came with version 2 of the database. Its key is the id of the icon, so an icon has one goal and two phones agree on it. A goal asks for up to 7 times a week or 28 times a month.
- Nothing about progress is saved. It is the number of days with the icon in the week or month around the open day, and the week starts where Settings says.
- The Goals card is a block, so it folds, moves and hides like the others. A tap on a goal logs its icon for that day.
- A reached goal turns gold and gets a tick. The card gets a gold edge when all of them are reached.
- `/goals` has the list. Symptoms aren't offered there, because nobody aims for one.
- An icon that is deleted takes its goal along.

## 2 Themes

A theme is five looks and maybe something behind the calendar, as in [dailybean-themes.jpg](../ref/dailybean-themes.jpg). The stars are the default. Besides them and the beans there are five, all our own drawings. Stars, Beans, Sky and Garden have faces, the other three don't:

| Theme | Great to awful | Behind the calendar |
| --- | --- | --- |
| Stars | bright gold to grey | hills under a crescent moon and small stars |
| Sky | sun, sun behind a cloud, cloud, rain, thunder | hills and two balloons, with stars in the dark |
| Garden | sunflower, blossom, leaf, bellflower, acorn | a meadow with flowers |
| Growing plant | in bloom, bud, leaves, drooping, dry | |
| Lantern | bright to unlit | |
| Cup of tea | full to empty | |

- "Mood theme" in Settings opens a sheet that shows all of them. The choice is `settings.beans`.
- `src/lib/themes.ts` has every shape as a path, because the month's picture (part 5) draws the same ones on a canvas. `Bean.svelte` is still the only place in the app that draws a bean.
- The faces are the same in every theme that has them. Without one a thing can be read in more ways, so where a mood is picked its name stands below the picture.
- The theme syncs as a plain name. A version that doesn't have that theme shows the beans. Versions from before that only accept `classic`, `sky` and `garden`, and stop syncing until they are updated.
- The icons of the blocks have no faces or people either. `FACELESS` in `seed.ts` has the pictures from before and what the store shows instead.
- The colours are in `app.css` under `[data-beans]`, and the root element carries the chosen name. The charts use the same `--mood` variables, so they follow the theme. The marks for taken medications are `--taken`, a green that no theme or app color changes.
- To add a theme, add it to `THEMES` and give it colours and a `--notch`, the colour of its ground.

**App color** in Settings is separate from the beans: eight ready colors, and one the person mixes with a hue and a strength.

- "Starlight" (the default: night blue by day, gold by night) and "Leaf" (the first design's green) are written by hand in `app.css`. Every other color comes from `--hue` and `--strength` under `[data-colour]`, in `oklch()`. The lightness of each shade is fixed there, so text can be read in every hue, light and dark. A browser test measures that.
- Beans, levels, sleep, medications and warnings keep their colors, because those mean something.
- `settings.colour` has the two numbers, so `app.html` can set them before the first paint. To add a ready color, add it to `COLOURS` in `src/lib/colours.ts`.
- The choice stays on the device. An older version of the app refuses synced settings that it doesn't know, and its sync would stop.

## 3 More report cards

- Sleep Analysis is in the monthly report. Every day is a column from 6 PM the evening before to 6 PM, so a night is one piece, and naps stand below it. Above the chart are the usual bedtime, the usual wake-up time and the average length.
- The usual times are averages on a circle, or 23:00 and 01:00 would give noon. The night is the longest period of a day that isn't a nap, and a day with only naps has none. A nap starts between 9 AM and 6 PM and takes less than 3 hours, so two hours of sleep at 3 AM are a short night.
- Bars are orange under 6 hours, as in the daily chart, green from 6 to 9, and darker above 9. The length of the bar says the same without colour.
- Icon Deep Dive is in both reports. It shows how many days with one icon had each mood, and compares their average with that of all rated days. It opens on the most frequent icon, and a tap on it lists the others. Under 0.1 it says "about the same", like Best & Worst.
- Days in a row is the first card of the report, and always about now. Any day with something on it counts, also one that is filled in later: a tap on a missed day opens it. Today doesn't break the row before it is logged. A row that ended is never called lost, and "Show days in a row" in Settings hides the card on that device.
- The line of Mood Flow has the colours of the moods. A tap or drag shows the nearest rated day, and a tap on that opens it. "Mark the days with an icon" rings the days with that icon. A year has a point per month, so there it only shows the average.

## 4 PIN lock

A four-digit code keeps curious people out. It doesn't encrypt anything: someone who can open the browser's developer tools can read the days and the PIN.

- "PIN lock" in Settings asks for the digits twice. When there is a PIN, the same row changes it or turns it off.
- The app locks when it opens and after a minute in the background. A shorter visit to another app, or picking a photo, doesn't lock it.
- The lock is a modal `<dialog>`, so it lies above an open sheet or photo. The page below stays as it was.
- There is no server that could reset a forgotten PIN, and deleting the journal would be too high a price. So "Forgot your PIN?" removes it after 24 hours. Entering the right PIN before then calls that off. Moving the phone's clock forward gets around the wait, and only a server could prevent that.
- The PIN is `settings.pin`. A backup file (task 20) leaves it out.

## 5 Share the month

- The share button is at the top of the monthly report. It opens a sheet with the picture, "Share" and "Save to this device".
- `src/lib/picture.ts` draws the beans, the theme and the number of days per mood on a canvas of 1080 by 1485 pixels. It has no icons and no notes, so nothing private goes along by accident.
- A canvas doesn't know CSS variables, so every colour is read from the page. The picture has the theme, dark mode and first weekday that the app has.
- The picture is ready before "Share" can be tapped. Browsers refuse to share when more than a moment passes between the tap and the call.
- In an iPhone's Home Screen app, a download opens a preview without a way back. So an iPhone only gets the share menu, where "Save Image" is one of the choices.

## 6 Exercise and steps

Typed in by hand, because a web app can't read Apple Health or Health Connect. [dailybean-sleep.jpg](../ref/dailybean-sleep.jpg) shows both cards.

- A day has `exercise`, a list of a name and minutes, and `steps`. Zero steps is an answer, an empty field is "not logged". An empty exercise list isn't kept.
- "+" offers 15 activities, and starts with the minutes of the last time. Minutes or steps that can't be right aren't kept: leaving the field brings back the number from before.
- Both are chips on the day card, words in the journal's search, and rows in the daily chart.

## 7 Fortune cookie

One friendly line per day, as in [dailybean-fortune.jpg](../ref/dailybean-fortune.jpg).

- The cookie is at the top right of the calendar, with a red dot until it is opened that day. A tap breaks it, and the line stays there for the rest of the day.
- `src/lib/fortunes.ts` has the lines. The date picks one, so every line comes once before the first comes back, and two phones show the same one.
- The lines are our own. They are read on bad days too, so they give no orders and promise nothing about money, luck or getting well.
- The day it was last opened is `settings.fortune`.

## Done when

The first one needs a real phone.

- [ ] On a real iPhone and a real Android phone: "Share" on the month's picture opens the phone's share menu with the picture in it, and "Save Image" works in the iPhone's Home Screen app.
- [x] Days and blocks saved by the version before stay as they are after the update.
- [x] Every new screen looks right in light and dark, at 320 px, and with text twice as large.
- [x] Changes made in two windows are all kept, and a double tap on × removes one exercise.
- [x] `npm run check` and `npm test` pass.
