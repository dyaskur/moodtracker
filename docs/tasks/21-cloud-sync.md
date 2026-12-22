# 21 Cloud sync

This comes after export and import, because a backup file has to exist before anything can go wrong with a server. The same journal then shows on two devices, and the app still works fully offline.

## Decide first

| Option | For | Against |
| --- | --- | --- |
| [Dexie Cloud](https://dexie.org/pricing) | Works with the existing Dexie tables, with login and offline changes included | Free for 3 users, then €0.12 per user a month. Hosting it yourself costs €3,495 once |
| Own server with a small sync endpoint | Full control, one table per user | Login, conflicts and photos are your own work |

## What the MVP already prepares

- One entry per day and one function that changes it, `saveEntry`, so there is one place to add sync.
- `updatedAt` on each day settles most conflicts: the later change wins.
- Screens read from memory, so sync only has to update that copy and the database.

## Look out for

- Dexie Cloud needs [keys that are unique across all users](https://dexie.org/cloud/docs/best-practices), or private keys that start with `#`. The date and block keys then become `#2026-12-22` and `#symptoms`. A table's primary key can't be changed in place, so copy the rows to new tables once.
- `saveBlocks` and `saveMeds` rewrite their whole table. Before syncing, save only the rows that changed, or two devices overwrite each other.
- A deleted day needs a marker. Without one, the other device brings it back.
- `updatedAt` comes from the phone's clock, which can be wrong.
