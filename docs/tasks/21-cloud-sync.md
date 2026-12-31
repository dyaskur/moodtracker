# 21 Cloud sync

Optional sync lets the same journal appear on two devices. Logging still works without an account or a network. Build this after backup and restore; the offline app remains the source of immediate reads and writes.

## Agreed direction

Use our own backend, not Dexie Cloud. Prefer services with free allowances; check current limits before deployment rather than promising that usage will always be free.

| Part | Choice | Responsibility |
| --- | --- | --- |
| App | Existing Svelte PWA and local Dexie database | Instant offline reads and writes, pending changes |
| Login | Google sign-in | Optional account for syncing; no login needed for local use |
| API | Cloudflare Workers | Verify login, issue sessions, authorize every operation, accept and return changes |
| Records | Cloudflare D1 | Users, sync revisions, days, blocks, medications, goals, safety-plan fields and synced settings |
| Files | Private Cloudflare R2 bucket | Photos, uploaded separately from records; no public bucket access |

Google login needs an OAuth client configured for the production origin and callback. The API verifies Google's identity and maps it to a stable internal user ID; it must not trust an email or user ID supplied by the browser. Use an established OAuth/session implementation when implementation begins.

## Implementation order

1. Add the Worker, D1 migrations and local backend tests. Keep deployment configuration separate from the static Pages app. Decide whether production uses a same-origin API route or an API subdomain before configuring cookies and OAuth callbacks.
2. Add optional Google sign-in and sign-out. Local data stays on the device. Confirm which account receives existing local data before the first upload, and keep pending changes bound to that account so switching users cannot mix journals.
3. Add durable pending changes in IndexedDB. Every local write and its pending operation must be saved atomically. Sync after a successful connection and when the app returns to the foreground; failure must never block logging.
4. Sync records with server revisions, a per-account change cursor, idempotent operation IDs and deletion markers. Include custom blocks, scale names, medication histories, goals and the safety plan. Keep device-only settings such as the PIN out of sync.
5. Upload photos to R2 using account-authorized object keys. Retry interrupted uploads; publish a photo reference only when its upload has succeeded. Download missing photos for offline access and handle unavailable files without losing the day.
6. Add visible sync status, retry and disconnect controls. Test a real two-device workflow before enabling sync for everyone.

## Conflict and deletion rules to settle before implementation

- Existing `updatedAt` comes from the device clock. Do not use it as the sole authority for cloud conflicts; use server revisions and detect concurrent edits.
- A concurrent edit must not silently discard a whole day's notes or photos. Keep both conflicting versions until the person chooses, with a clear recovery path.
- A deleted record needs a tombstone so an offline device cannot resurrect it. Define tombstone retention and how a long-absent device resynchronizes.
- `saveBlocks`, `saveMeds` and `saveGoals` currently rewrite entire tables. Track changes per record, including reordering and deletions, before syncing them.
- Backup merge/replace is a local operation today. Define how it queues cloud updates and deletions before enabling restore on a synced account.
- R2 object cleanup must not delete a photo still referenced by another revision or pending operation.

## Acceptance checks

- [ ] Local use, including first-run logging, never requires login.
- [ ] An offline edit survives restart and reaches a second device after reconnecting.
- [ ] Two devices editing the same day expose a conflict without silently losing text or photos.
- [ ] Deletion remains deleted after a long-offline device reconnects.
- [ ] Interrupted sync and repeated requests do not duplicate records or photos.
- [ ] Account switching, sign-out and restore do not mix data between accounts.
- [ ] Record and file endpoints reject access to another account's data.
- [ ] Free-tier allowances and expected usage are checked before provisioning.

## Current implementation

The local backend foundation is implemented in [`cloud/`](../../cloud/README.md): Worker handler, D1 migration, Google OpenID Connect login/session flow, revision-checked operations, durable idempotent responses, paginated changes, tombstones and account-scoped immutable R2 photos. Tests exercise the real local Workers/D1/R2 runtime with simulated Google responses. CI tests it without cloud credentials and still deploys only the static app.

When a journal is connected to an account that already has one, records that both have are joined instead of raising a conflict (`src/lib/merge.ts`): a day keeps the notes, photos, icons and tags of both, single values such as the mood come from the version changed last, and settings and goals come from the account. The same happens later for a record that two devices each created before syncing. Two edits of one synced record still wait for a choice, which can now also be to combine them. A day whose photos together exceed the limit always waits for a choice; the person can combine it by picking which photos to keep.

A conflict shows only the parts that differ, in words (`src/lib/versions.ts`). Before connecting, `previewConnect` reads the account and counts the days on each side without changing anything.

A journal can move to another account, only after the person confirms which account it leaves (`bindAccount` with `from`). It then connects as if for the first time. Nothing is deleted from the old account, and other devices stay with it.

The same medication added on two devices has two ids. Medications asks whether two with the same name, dose and count are the same (`src/lib/join-meds.ts`). The smaller id stays, so that every device keeps the same one, and its `joined` list has the ids it replaced. Another device needs that list to keep its reminders, and to move doses that it logged before it knew.

Connecting a device that already has days keeps a copy of its journal in the `before` table for 30 days. It goes earlier only when everything here was uploaded and nothing from another device came in. "Undo connecting" puts that copy back and ends the tie with the account. It is local: the account and other devices keep the combined journal. The photos of the copy are those that `cloudPhotos` already keeps.

The PWA integration works against the local backend: atomic account-bound pending changes, first-upload confirmation, full incoming-record validation, explicit conflict choices, offline photo downloads, backup restore tracking, status, retry and disconnect. Automated browser tests use two isolated profiles with real local Workers/D1/R2. They cover offline API/restart/reconnect, notes, photos, safety plans, conflicts, lost acknowledgements, deletion through restore and account separation. Google credentials are configured locally; a complete real Google sign-in and two-physical-device check still remain.

Sync is available in development and opt-in builds (`VITE_CLOUD_SYNC=true`), not on the live site. The local API uses a same-origin contract; production hosting and bindings still need approval. No production database, bucket or API has been provisioned. Photo/history cleanup is deferred to avoid removing files needed by pending or conflicting versions.
