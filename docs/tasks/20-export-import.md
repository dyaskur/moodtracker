# 20 Export and import

The person can save everything to a file, bring it back on another phone, and hand a readable report to a doctor.

"Backup & export" in Settings opens `/backup`. The welcome screen has "Restore a backup" too, because a new phone, an iPhone's Home Screen app and another web address all start there.

## 1 Backup

- `makeBackup` in `src/lib/backup.ts` puts the entries, blocks, medications, goals, safety plan, settings and photos in one JSON file, `moodtracker-2026-12-22.json`. Photos are base64.
- Every photo has a line of its own. The file is valid JSON, but the app writes and reads it line by line: browsers don't allow a text of more than about 500 MB, and with a photo a day that is reached within a few years.
- `version` is 4, adding the safety plan. Raise it when an older app would read a new file wrongly. An app that finds a higher number asks for an update and changes nothing.
- The PIN stays out, and so do the things that belong to one device, such as the dismissed install card.
- The file is ready before "Share or save" shows. See part 5 of [task 19](19-dailybean-extras.md) for why. Chrome on Android can't share a `.json`, so there it is a download.

## 2 Restore

- `readBackup` reads and checks the whole file first: every date, time, level and id, and that the last line is there. One wrong value refuses the file. `makeBackup` runs the same check, so a file that couldn't be restored is never handed out.
- Then the person chooses. "Merge" is first. "Replace everything" asks once more. On the welcome screen there is nothing to lose, so it only asks whether this is the right file.
- When merging, the later `updatedAt` wins for each day. Names, order and settings stay as they are here, and blocks, icons, medications and goals that are missing here are added. A medication that was stopped or started again on the other phone is so here too.
- Safety-plan fields already on this device win during merge, including deliberate blanks. Replace takes the plan from the backup; older backups have no plan, so replacing with one clears it.
- Format-4 backups must contain a plan array, even if empty. An incomplete format-4 file cannot silently clear the plan.
- Everything is written in one transaction, so a restore that fails changes nothing. Photos that no day uses any more are removed in it too.
- If the transaction committed but refreshing the screen fails, the app applies the backup settings and restarts the screen. It must not describe that as a rollback.
- While it runs, `Restoring.svelte` covers the app in every window. A tap would save an old copy over a restored day. A window that shows the "wasn't saved" banner is the exception: its last change exists nowhere else, so it keeps that and doesn't read the restored days.
- Safety-plan retries check a device-only restore generation inside their write transaction. An older retry cannot overwrite a restored field; the window keeps its unsaved text available to copy and asks for a reload.
- With a PIN, the question what to do with the file waits until the app is unlocked.
- Two things that merging can't know: a day that was deleted here comes back if the file has it, and a medication typed in on both phones is there twice.

## 3 Spreadsheet

- One CSV row per logged day: mood, the four levels, hours of sleep, doses, exercise, steps, symptoms, other icons and the note.
- An empty cell is "not logged", and 0 is an answer.
- A note that starts with `-`, `=`, `+` or `@` gets an apostrophe, or a spreadsheet takes it for a formula.

## 4 Report to print

- "Print the report or save it as PDF" is in the share sheet of the monthly report, and behind the printer button of the other two. The browser's own Print works too, also for the annual report.
- The paper has two columns and is always light. Buttons, the tab bar and the line for one day are left out, and no card is cut in two. A month fits on one or two A4 pages.
- The charts were drawn for the width of the screen, so a column keeps that width and the whole page is made smaller.
- In a Home Screen app on iOS 27, `window.print()` [does nothing and gives no error](https://bugs.webkit.org/show_bug.cgi?id=327504). It was [reported to work again in 27.3](https://tips.ojapp.app/en/ios-pwa-window-print-2/). If `beforeprint` doesn't come within a second, the report says so.

## Done when

The first three need a real phone.

- [ ] On an iPhone: a backup made in Safari is saved to Files, and "Restore a backup" on the welcome screen of the Home Screen app brings the days along.
- [ ] On an Android phone: the backup is in Downloads, and the file picker lets the person choose it.
- [ ] On an iPhone with iOS 27.3 or later, the print screen opens from the Home Screen app.
- [x] A backup with 300 photos (160 MB) restores to exactly the same data. On a computer, reading and checking it takes about 6 seconds.
- [x] A damaged file, a file from a newer version and a restore that fails halfway change nothing.
- [x] `npm run check` and `npm test` pass.
