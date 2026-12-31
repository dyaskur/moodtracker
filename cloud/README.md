# Cloud sync foundation

The Worker and optional PWA sync client run locally. Production uses Pages Functions at `/api/*` on the app's own domain, without changing DNS. Sync remains hidden until the repository variable `CLOUD_SYNC_ENABLED` is `true`; only main builds enable it. Preview builds stay offline-only and never receive production bindings.

## Run without a Cloudflare account

Use Node 24. From the repository root:

```sh
npm ci --prefix cloud
npm run check --prefix cloud
npm test --prefix cloud
npm run migrate:local --prefix cloud
npm run dev --prefix cloud -- --port 8788
```

Tests use the Workers runtime with isolated local D1 and R2 storage. Google is simulated, including authorization-code exchange, PKCE and account identity. They never contact Google or a Cloudflare account. The build command is a Wrangler dry run, not a deployment.

The local Worker listens on port 8788 with `APP_ORIGIN=http://localhost:8787`. In a second terminal, start the PWA from the repository root:

```sh
npm run dev -- --port 8787 --strictPort
```

Open `http://localhost:8787/settings`. Vite forwards `/api/*` to the Worker and preserves the app origin, so the app, cookies and OAuth callback share one origin. Without Google credentials, sign-in returns `503 login_not_configured`; there is no development bypass in the Worker. For a real local login, copy `cloud/.dev.vars.example` to `cloud/.dev.vars`, supply a Google **Web application** OAuth client and register `http://localhost:8787/api/auth/callback`. Never commit the secret. Local data lives under `cloud/.wrangler/`, separate from production.

Sign in, then confirm the account before uploading the journal. Disconnect pauses sync locally, including offline, and keeps pending changes bound to that account. Reconnect with the same account. Signing in with a different account syncs nothing until the person confirms "Move to this account", which names both accounts; the old account keeps its copy.

`npm run test:sync` from the repository root exercises two isolated browser profiles against real local Workers/D1/R2. It uses disposable seeded sessions, not real Google credentials. The separate API tests cover Google OpenID Connect with simulated provider responses.

## HTTP contract

The website uses the API from its own origin. `APP_ORIGIN` has no trailing slash. Every write must include that origin in its `Origin` header. Production cookies use `Secure`, `HttpOnly`, `SameSite=Lax` and the `__Host-` prefix. CORS is limited to the phone app, below.

The phone app's web view has the origin `https://localhost` (Android) or `capacitor://localhost` (iOS). Only these two get CORS, without credentials. Their cookies are ignored: they send the session as `Authorization: Bearer <token>`. Android keeps that token in the app's no-backup folder, so a restored backup or a new phone brings the journal but asks to sign in again. iOS still keeps it in the web view's storage. Google refuses to sign in inside a web view, so the app logs in through the phone's browser:

1. The app makes a random 64-digit hex verifier and opens `/api/auth/google?app=<SHA-256 of the verifier, in hex>`. Google always asks which account to use.
2. The callback opens `com.yaskur.moodtracker://auth?code=<code>`, or `?error=login_failed`. It sets no session in the browser.
3. The app posts `{ "code", "verifier" }` to `/api/auth/app` and gets `{ "token" }`. The code works once, for two minutes, and only with the verifier, so another app that catches the link can't use it.

This needs no migration and no change to the Google client.

| Endpoint | Result |
| --- | --- |
| `GET /api/auth/google` | Start Google login with a ten-minute, single-use state and PKCE |
| `GET /api/auth/callback` | Exchange the code, verify Google's account identity through OpenID Connect, set a 30-day session, return to Settings |
| `POST /api/auth/app` | Exchange a phone app's login code for a 30-day session token |
| `GET /api/session` | Stable internal account ID and verified email, or `{ "account": null }` when signed out; no token in the response |
| `POST /api/auth/logout` | Revoke this session without deleting local or cloud records |
| `POST /api/account/delete` | Delete the account, its records, photos, purchases and every session. Needs `X-Moodtracker-Account` |
| `POST /api/operations` | Apply one record change or return its conflict |
| `GET /api/changes?cursor=0` | Up to 100 current record revisions after the cursor, next cursor and `hasMore` |
| `POST /api/billing/reserve` | Hold a launch-price place for 30 minutes, or `{ "launch": false }`. Only while billing is on |
| `POST /api/billing/verify` | Check `{ product, token }` with Google Play and unlock this account. Only while billing is on |
| `PUT /api/photos/:id` | Upload a JPEG or WebP of at most 5 MiB under this account's immutable photo ID |
| `GET /api/photos/:id` | Download this account's photo; never cache it in a shared cache |

An operation is a JSON object of at most 256 KiB:

```json
{
  "operationId": "unique-device-operation-id",
  "kind": "entries",
  "id": "2026-12-27",
  "baseRevision": 0,
  "data": {
    "date": "2026-12-27",
    "mood": 3,
    "scales": {},
    "icons": [],
    "note": "A quiet day.",
    "photos": [],
    "updatedAt": 1798329600000
  }
}
```

Kinds are `entries`, `blocks`, `meds`, `goals`, `plan` and `settings`. Non-entry records use their own `id`; each plan field is a record. Settings use the single ID `preferences` and allow only `language`, `theme`, `beans`, `weekStart`, `conditions`, `scales`, `sleepTimes`, and `noteFont`. PINs and device onboarding state are refused. The server validates the envelope, record identity and photo references; the client reuses the backup payload checks before applying incoming records. Authenticated sync requests include `X-Moodtracker-Account`; the server refuses a session that switched accounts after the client checked it.

`baseRevision: 0` means the record has never existed. Set `data: null` to delete. A successful response has `status: "applied"` and `{ kind, id, revision, data }` in `record`. A stale revision returns HTTP 409 with `status: "conflict"` and that same shape containing the current server version. The submitted version and the response are saved together. The client must retain its pending version and ask the person to choose; it must not automatically retry against the newer revision. The resolving choice uses a new operation ID and the latest revision.

Operation IDs are unique per account. The identical retry returns the original response, even after later edits. Reusing an ID for different input returns `409 operation_id_reused`. A D1 transaction commits the operation, record, change cursor and response together. Device clocks never decide the winner. Cursors are opaque monotonic integers; gaps from other accounts are normal.

The shared schema gate intentionally rejects malformed payloads accepted only by the never-deployed prototype, including retries of those payloads. This is a pre-release contract tightening, not a migration of a live API. Valid PWA operations retain the identical-retry guarantee above.

Deleted records are retained indefinitely, and so are operation responses. With migration 0002 only the newest change of each record is kept, and with billing on, an applied operation keeps a hash of its request instead of a copy. A long-offline device therefore still sees tombstones. Photos cannot be overwritten or deleted through this API. With billing on, a photo that no current day uses is removed after a week, the next time the account syncs; a device that still needs it uploads it again. A different photo needs a new ID. Interrupted/repeated identical uploads are safe, and entry changes are refused until their photos exist.

The Worker and PWA share record admission checks in `src/lib/cloud-contract.ts`. Pulls omit superseded revisions, so correcting a legacy malformed record with a valid revision repairs fresh-device sync without deleting history. An oversized or unsupported operation stays on its device with a warning and does not block unrelated uploads. Editing or deleting that record retries with a new operation only after a definitive rejection; uncertain requests retain their original IDs and payloads.

Restoring a bound journal also queues its replacements and deletions for the account, even while sync is paused. The restore sheet warns about this before confirmation. A backup containing different photo bytes under an existing ID gets a new photo ID; archived bytes needed by pending requests never change.

Paid sync is off unless `PLAY_BILLING` is `on`. See [Paid cloud sync](../docs/paid-sync.md).

## Google login on Android

The Android app shows Google's own account picker (Credential Manager) instead of the browser:

1. `POST /api/auth/native/start` gives a nonce that works once, for ten minutes, and the web client's ID.
2. Google signs an ID token for that client with the nonce in it.
3. `POST /api/auth/native` checks the signature, issuer, audience, expiry, verified email and nonce, then answers with the same bearer token as the browser login. Both ways lead to the same account.

Only the app's origins may call these. If the picker can't be used, for example without Google Play services, the app opens the browser login. Closing the picker does nothing.

Google only answers apps it knows. In the Google Cloud project of the web client, make one **Android** OAuth client per signing key, with package name `com.yaskur.moodtracker` and the key's SHA-1. Nothing from them goes into the app or the server.

| Key | SHA-1 from |
| --- | --- |
| Test APKs | `keytool -list -v -keystore ~/.android/debug.keystore -storepass android` |
| Google Play | Play Console, under app signing, after the first upload |

## Moving the website to another address

`APP_ORIGIN` can hold more than one address, with a space between them. Each has its own cookies and its own way back from Google, and all lead to the same accounts. To move from `moodtracker.gj.lc` to `starmood.gj.lc`:

1. Add `starmood.gj.lc` as a custom domain of the Pages project, and point its DNS record (CNAME) at `moodtracker-39h.pages.dev`.
2. Add `https://starmood.gj.lc/api/auth/callback` to the Google web OAuth client, and keep the old one.
3. Set production `APP_ORIGIN` to `https://starmood.gj.lc https://moodtracker.gj.lc` and deploy again.

The phone apps call `starmood.gj.lc`, so do this before anyone installs them. A browser keeps a separate journal for each address: without sync, someone who used the old one needs a backup to bring their days along.

## Before production activation

1. Confirm the Cloudflare account before changing resources. The intended account is `dyas@yaskur.com`. Keep other machines' logins unchanged.
2. Create a D1 database with `migrations/0001_sync.sql` and a private Standard-class R2 bucket. Cloudflare requires Dashboard activation of R2 first. Configure the Pages project's **production** bindings as `DB` (D1) and `PHOTOS` (R2). Leave preview bindings empty. Do not point pull-request code at production data.
3. Set production `APP_ORIGIN=https://starmood.gj.lc` and the `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` secrets in Pages. Register `https://starmood.gj.lc/api/auth/callback` on the Google web OAuth client. Never put secrets in frontend environment variables, issues or PRs.
4. Set repository variable `CLOUD_SYNC_ENABLED=true` only after bindings and credentials are ready. Main CI builds the PWA with `VITE_CLOUD_SYNC=true`, bundles `cloud/functions`, and deploys its Worker plus generated `_routes.json` with the app. Only `/api/*` invokes the function; static app assets stay on Pages. Screenshot fixtures use an explicitly signed-out session and never access account data. To disable the integration again, unset the repository variable and redeploy main. Offline logging remains available without an account.
5. Verify real Google login, two physical devices, offline/restart/reconnect, account switching and free-plan CPU limits before exposing a sync switch.
6. Confirm the pre-release photo budgets before exposure: 100 MiB or 1,000 photos per account, 1 GiB or 10,000 photos across this deployment. D1 reserves bytes and an object slot atomically before every new R2 ID, including unreferenced uploads. Interrupted uploads keep their reservation; retries of the same ID reuse it even at the limit. Reservations are not automatically reclaimed because an R2 write may have completed despite an uncertain response. These limits bound stored photos, not request charges, other projects, or a Cloudflare billing account. This never-deployed prototype adds the ledger to its initial schema; recreate disposable local databases made before it.

## Free allowances are limits, not an unlimited-free promise

Checked 27 December 2026 against [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/):

| Service | Included allowance |
| --- | --- |
| Workers Free | 100,000 requests/day; 10 ms CPU per invocation |
| D1 on Workers Free | 5 million rows read/day, 100,000 rows written/day, 5 GB total storage |
| R2 Standard | 10 GB-month storage, 1 million Class A and 10 million Class B operations/month; no egress charge |

For a small personal rollout of 10 people saving 20 changes/day, the record API receives about 200 writes/day. Each applied operation writes multiple rows and indexes, not just one. Uploads, photo checks, retries, polling, old revisions and other apps on the account add usage. Ten people adding three 500 KB photos/day would add about 450 MB/month before cleanup. This is an estimate, not a measured production workload or a billing cap. R2 can charge beyond its allowance; activating it or changing any billing setting requires approval. Nothing here activates a subscription or upgrades Workers.
