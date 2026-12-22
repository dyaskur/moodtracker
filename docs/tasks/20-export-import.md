# 20 Export and import

This is for much later. The person can save everything to a file, bring it back on another phone, and hand a readable report to a doctor.

## Parts

1. Backup: one file with entries, blocks, medications, settings and photos. JSON with the photos as base64 is the simplest. Add a version number from the start.
2. Restore: read the file, check it fully before changing anything, then ask "Replace everything" or "Merge". When merging, the newer `updatedAt` wins for each day.
3. Spreadsheet: one CSV row per day with mood, the four levels, hours of sleep, doses taken and symptoms.
4. Report to print: the monthly report with a print stylesheet, saved as PDF from the phone's print screen.

## What the MVP already prepares

Every day has `updatedAt`. Names, pictures and doses are stored as data, so a file is readable on its own. Symptoms and other icons have fixed ids, so two phones agree on them.

## Look out for

- `window.print()` was reported as broken in Home Screen apps on iOS 27 before 27.3. Test it on a real iPhone.
- Photos make the file large. Test with 300 of them.
- A half-finished import must change nothing, so run it in one Dexie transaction.
