# Cloud sync foundation

The Worker in this directory runs locally. It does not change the offline app or enable sync on the live site. There is no production database, bucket, OAuth client or API deployment yet.

## Run without a Cloudflare account

Use Node 24. From the repository root:

```sh
npm ci --prefix cloud
npm run check --prefix cloud
npm test --prefix cloud
npm run migrate:local --prefix cloud
npm run dev --prefix cloud
```

Tests use the Workers runtime with isolated local D1 and R2 storage. Google is simulated, including authorization-code exchange, PKCE and account identity. They never contact Google or a Cloudflare account. The build command is a Wrangler dry run, not a deployment.

Local development listens on port 8787. Without Google credentials, sign-in returns `503 login_not_configured`; there is no development bypass in the Worker. For a real local login, copy `.dev.vars.example` to `.dev.vars`, supply a Google **Web application** OAuth client and register `http://localhost:8787/api/auth/callback`. Never commit the secret. Local data lives under `.wrangler/`, separate from production.

## HTTP contract

The API currently requires the same origin as the app. `APP_ORIGIN` has no trailing slash. Every write must include that origin in its `Origin` header. Production cookies use `Secure`, `HttpOnly`, `SameSite=Lax` and the `__Host-` prefix. No cross-origin API or CORS is enabled.

| Endpoint | Result |
| --- | --- |
| `GET /api/auth/google` | Start Google login with a ten-minute, single-use state and PKCE |
| `GET /api/auth/callback` | Exchange the code, verify Google's account identity through OpenID Connect, set a 30-day session, return to Settings |
| `GET /api/session` | Stable internal account ID and verified email; no token in the response |
| `POST /api/auth/logout` | Revoke this session without deleting local or cloud records |
| `POST /api/operations` | Apply one record change or return its conflict |
| `GET /api/changes?cursor=0` | Up to 100 changes, next cursor and `hasMore` |
| `PUT /api/photos/:id` | Upload a JPEG of at most 5 MiB under this account's immutable photo ID |
| `GET /api/photos/:id` | Download this account's JPEG; never cache it in a shared cache |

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

Kinds are `entries`, `blocks`, `meds`, `goals`, `plan` and `settings`. Non-entry records use their own `id`; each plan field is a record. Settings use the single ID `preferences` and allow only `language`, `theme`, `beans`, `weekStart`, `conditions`, `scales`, `sleepTimes`, and `noteFont`. PINs and device onboarding state are refused. The server validates the envelope, record identity and photo references; the future client must also validate the full application payload before applying it locally.

`baseRevision: 0` means the record has never existed. Set `data: null` to delete. A successful response has `status: "applied"` and `{ kind, id, revision, data }` in `record`. A stale revision returns HTTP 409 with `status: "conflict"` and that same shape containing the current server version. The submitted version and the response are saved together. The client must retain its pending version and ask the person to choose; it must not automatically retry against the newer revision. The resolving choice uses a new operation ID and the latest revision.

Operation IDs are unique per account. The identical retry returns the original response, even after later edits. Reusing an ID for different input returns `409 operation_id_reused`. A D1 transaction commits the operation, record, change cursor and response together. Device clocks never decide the winner. Cursors are opaque monotonic integers; gaps from other accounts are normal.

Deleted records, change history and operation responses are retained indefinitely in this foundation. A long-offline device therefore still sees tombstones. Photos cannot be overwritten or deleted through this API, so a pending/conflicting revision keeps its files. A different photo needs a new ID. Interrupted/repeated identical uploads are safe, and entry changes are refused until their photos exist. Reference-aware cleanup and history compaction must be designed before retention is shortened.

## Before production activation

1. Approve a same-origin `/api/*` deployment. Pages Functions can host this handler without moving DNS; a standalone Worker would need an approved routing arrangement. No production routing or Pages deployment script is changed here.
2. Approve one D1 database and a private Standard-class R2 bucket in the intended account. Configure bindings separately for previews and production. Do not point pull-request code at production data.
3. Configure a Google web OAuth client with the approved callback, then install its secret through the deployment's secret mechanism. Never paste secrets into an issue or PR.
4. Connect the PWA: durable account-bound outbox, confirmation before first upload, full incoming-record validation, pull/apply transactions, conflict UI, photo downloads, restore handling, retry and disconnect. Logging must still work with no account.
5. Verify real Google login, two physical devices, offline/restart/reconnect, account switching and free-plan CPU limits before exposing a sync switch.

## Free allowances are limits, not an unlimited-free promise

Checked 27 December 2026 against [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/):

| Service | Included allowance |
| --- | --- |
| Workers Free | 100,000 requests/day; 10 ms CPU per invocation |
| D1 on Workers Free | 5 million rows read/day, 100,000 rows written/day, 5 GB total storage |
| R2 Standard | 10 GB-month storage, 1 million Class A and 10 million Class B operations/month; no egress charge |

For a small personal rollout of 10 people saving 20 changes/day, the record API receives about 200 writes/day. Each applied operation writes multiple rows and indexes, not just one. Uploads, photo checks, retries, polling, old revisions and other apps on the account add usage. Ten people adding three 500 KB photos/day would add about 450 MB/month before cleanup. This is an estimate, not a measured production workload or a billing cap. R2 can charge beyond its allowance; activating it or changing any billing setting requires approval. Nothing here activates a subscription or upgrades Workers.
