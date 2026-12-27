# Moodtracker plan

Moodtracker is a DailyBean-style journal that also charts highs and lows, sleep, medications and symptoms. It is a Svelte PWA that works fully offline and keeps every day on the phone. The MVP is 18 tasks, and each one has its own file.

![Calendar, quick log, entry and monthly report](ref/mock-light.png)

These pictures are the design. The calendar, beans, icon blocks and report cards follow DailyBean. The "Highs & lows" block and the daily chart are the additions for people with bipolar disorder, depression, PTSD or anxiety. The [other screens](#screens) and dark mode are below.

## Build the tasks in order

Each task builds on the ones before it and ends with a checklist. If a coding agent does the work, give it this file and one task file at a time. Commit after every task.

### Log a day

After task 6 the app is already a simple, usable DailyBean.

- [x] [01 Project setup](tasks/01-setup.md): an empty app that opens offline
- [x] [02 Data and storage](tasks/02-data.md): days, blocks and medications saved on the device
- [x] [03 Design system](tasks/03-design.md): colours, beans, icon tiles, sheets, headers
- [x] [04 App shell and quick log](tasks/04-shell.md): tab bar, and the centre bean that asks "How was your day?"
- [x] [05 Calendar](tasks/05-calendar.md): the month of beans and the day card
- [x] [06 Entry page and icon blocks](tasks/06-entry.md): log a full day by tapping

### Track everything

- [x] [07 Highs & lows](tasks/07-highs-lows.md): the strongest elevated, depressed, irritable and anxious level of the day
- [x] [08 Sleep](tasks/08-sleep.md): bedtime, wake time and naps
- [x] [09 Medications](tasks/09-medications.md): a medication list and one tap per dose
- [x] [10 Note and photos](tasks/10-note-photos.md): today's note and up to three photos

### See patterns

- [x] [11 Calendar filter](tasks/11-calendar-filter.md): show one mood level or one icon across the month
- [x] [12 Journal and search](tasks/12-journal.md): every day as a list, searchable
- [x] [13 Daily chart](tasks/13-daily-chart.md): highs, lows, sleep, medications and symptoms on one timeline
- [x] [14 Report cards](tasks/14-report-cards.md): Mood Flow, Mood Bar, Frequently Recorded, Best & Worst
- [x] [15 Annual report](tasks/15-annual-report.md): Year in Beans

### Make it yours and finish

- [x] [16 Customize](tasks/16-customize.md): add, rename, hide and reorder blocks and icons
- [x] [17 Welcome and settings](tasks/17-welcome-settings.md): choose conditions, theme and week start
- [ ] [18 Install and polish](tasks/18-install-polish.md): Home Screen install, empty states, speed and accessibility

## Later, after the MVP

19 and 20 are built. Like 18, they get their tick after the checks on a real phone at the end of each file. 21 and 22 are short on purpose: decide the details when you get there.

- [ ] [19 More from DailyBean](tasks/19-dailybean-extras.md): goals, themes, more report cards, PIN lock, sharing, exercise and steps, fortune cookie
- [ ] [20 Export and import](tasks/20-export-import.md): backup file, restore, spreadsheet, printing
- [ ] [21 Cloud sync](tasks/21-cloud-sync.md)
- [ ] [22 Reminders](tasks/22-reminders.md): these need a server, so they come after sync
- [ ] [23 Calm & support](tasks/23-calm-support.md): offline breathing guide, safety plan and country-labeled help links

Cloud sync will use our own Cloudflare Workers API, D1 records and R2 photos with optional Google login, not Dexie Cloud. Task 21 records the implementation order; nothing is provisioned yet.

## Rules for every task

1. Nothing needs the network. Fonts, pictures and code ship with the app, and no page calls a server.
2. Every tap saves at once. There is no save button, and Done only goes back.
3. Change a day only with `saveEntry(date, change)`. If a screen builds a whole entry and writes it, fast taps overwrite each other.
4. "None", "didn't sleep" and "0 taken" are answers. "Not logged" is a missing value. Show them differently, and leave days without a value out of averages.
5. Dates are `YYYY-MM-DD` strings in the phone's own timezone, made with `toKey()`. `toISOString()` gives yesterday's date on a Jakarta morning.
6. Keep whatever a past day uses. Hide a block or an icon, and give a medication an end date, but delete them only if no day has them.
7. Colour is never the only sign. Beans have faces, level marks grow, and chart bars differ in height.
8. Aim for tap areas of 44 px, use `rem` for font sizes, and let nothing scroll sideways at 320 px wide.
9. Use what the browser already has, such as `<dialog>`, `<details>` and `<input type="time">`, before writing or installing something.
10. A task is done when its checklist passes, `npm run check` shows no warnings, `npm test` passes, and the screen looks right in light and dark.

## Screens

| Page | What it is | Pictures |
| --- | --- | --- |
| `/` | Calendar, the start page | [calendar](ref/mock-calendar.png), [quick log](ref/mock-quick.png), [filter](ref/mock-filter.png) |
| `/entry?date=2026-12-22` | One day | [entry](ref/mock-entry.png) |
| `/report` | Monthly and annual report | [monthly](ref/mock-report.png), [annual](ref/mock-annual.png) |
| `/journal` | All days, with search | [journal](ref/mock-journal.png) |
| `/settings` | Settings | [settings](ref/mock-settings.png) |
| `/customize` | Blocks and icons | [customize](ref/mock-customize.png) |
| `/goals` | Goals | |
| `/backup` | Backup, restore and spreadsheet | |
| `/support` | Breathing, offline safety plan and help contacts | |
| `/medications` | Medication list | [medications](ref/mock-medications.png) |
| `/welcome` | First start | [welcome](ref/mock-welcome.png) |

![Filter, journal, annual report, customize, medications, welcome and settings](ref/mock-more-light.png)

Dark mode: [main screens](ref/mock-dark.png) and [other screens](ref/mock-more-dark.png). DailyBean's own screenshots are in `ref/dailybean-*.jpg`.

For exact sizes, open [mock.html](ref/mock.html) in a browser and copy from [mock.css](ref/mock.css). It uses the same colour variables as the app.

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| App | SvelteKit 3, Svelte 5, static adapter | Every page is a plain file, so any static host works and every page opens offline |
| Storage | IndexedDB through Dexie 4 | Holds photos too, and leaves a clear path to sync |
| Offline | SvelteKit's own service worker | About 20 lines, so a PWA plugin isn't needed |
| Pictures | 241 Fluent Emoji files copied into the app | One consistent style, 1 MB, no network |
| Reordering | `svelte-dnd-action` | The browser's own drag and drop doesn't work by touch |
| Styles and charts | Plain CSS variables and SVG | `light-dark()` covers dark mode, and the charts are only bars, dots and lines |
| Tests | Vitest and Playwright | Vitest for storage and calculations, Playwright for the offline check |

The code inside the task files was run before it was written down, with Svelte 5.63, SvelteKit 3.6, Vite 8.4, Dexie 4.4.7, TypeScript 6.0 and Node 24. With ten years of days and the processor slowed down six times, the storage code loaded everything in about 170 ms and showed a tap within 3 ms.

## Where code goes

```
src/
  app.html  app.css
  service-worker/index.ts
  lib/
    db.ts  seed.ts  dates.ts          tables, starting blocks, local dates
    store.svelte.ts                   every day in memory, and the functions that change it
    settings.svelte.ts                language, theme, week start, conditions
    text.ts  text.id.ts               every text in the chosen language; the English text is the key
    install.svelte.ts                 whether and how this browser can install the app
    meds.ts  photos.ts                logging a dose, adding a photo
    markdown.ts                       the few Markdown signs a note can use, and its word count
    goals.ts  exercise.ts             progress of a goal, the list of activities
    themes.ts  picture.ts             the shapes of the beans, the month as a picture
    backup.ts  csv.ts  files.ts       backup and restore, the spreadsheet, sharing and saving a file
    lock.svelte.ts  fortunes.ts       the PIN lock, a line for every day
    stats.ts  levels.ts  presets.ts   calculations, level texts, symptoms per condition
    Bean  Tile  Level  Glyph  Sheet  Header  TabBar  DayCard  MonthPicker  Photo  Conditions  InstallCard  InstallSheet  Markdown
    Backdrop  Cookie  Fortune  Lock  PinPad  ShareMonth  FileButtons  Restore   (.svelte)
    blocks/                           one component per block on the entry page
    report/                           one component per report card
  routes/
    (tabs)/                           calendar, report, journal, settings
    entry/  customize/  medications/  goals/  backup/  welcome/
```

## Choices you may want to change

- The Store tab became Journal. An MVP has nothing to sell, and a searchable list of days is more useful.
- There is one entry per day, as in DailyBean. Mood charts used in care also record the day's extremes, so several check-ins a day can wait.
- Highs & lows is separate from the bean. One day can be both high and low, and a single bean can't show that.
- A day shows only the mood, Highs & lows, Sleep, Emotions and the note, plus goals and medications once there are any, and Symptoms once a condition is picked. The other blocks wait under "Log more", unless the day has something in them. "Always show on a day" in Customize changes that for each block (`isMain()` in `store.svelte.ts`).
- Sleep asks only for the hours. "Enter bedtime and wake-up" switches to the times, which the chart in Sleep Analysis needs, and the next days then ask for the times too.
- Highs & lows can have rows with your own names. They have the same four levels, and they show in the calendar, the daily chart, the spreadsheet and the backup.
- A note can have a title and tags, and it understands only headings, quotes, lists, bold and italic. `markdown.ts` reads those into plain data, so a note can never add HTML to the page.
- The report covers a month, a year, or any days up to a year. More than 31 days get several daily charts of the same length, because the bars of one long chart would be too thin on a phone.
- "At the same time" on a day with both a high and a low marks it as mixed (`mixed` in the entry). The NIMH life chart asks this too, because a morning high and an evening low look the same without it.
- From 704 px wide (`44em`), so also on a small tablet held upright, the calendar, report and day page have two columns (`.sides` in `app.css`). The other pages stay one column of at most 600 px, because long lines and huge circles are harder to use. Which blocks go in the second column of a day is decided when the day opens, so no card changes sides while you log.
- Reminders wait until there is a server, because browsers can't schedule a notification by themselves.
- The app is in English and Indonesian. The names of the blocks and icons that come with it are saved in English and shown in the chosen language, and a name you typed stays as it is.
