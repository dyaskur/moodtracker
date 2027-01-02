import { SignJWT, importPKCS8 } from 'jose';
import type { Env } from './index';
import { cleanPhotos } from './photo-cleanup';

const LIFE = 'cloud_lifetime';
const publisher = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.yaskur.moodtracker/purchases/';
const oauth = 'https://oauth2.googleapis.com/token';
const failure = (error: string, status: number) => Response.json({ error }, { status });
const CHECK = 6 * 60 * 60; // how long a checked purchase is trusted
const AGAIN = 10 * 60; // how soon to ask again about one that is pending or unknown to Google
const GRACE = 3 * 24 * 60 * 60; // and how long when Google Play can't be reached
const now = () => Math.floor(Date.now() / 1000);
const limits = { free: 0, lifetime: 500_000_000 };
type Order = {
	obfuscatedExternalAccountId?: string; acknowledgementState?: string;
	purchaseStateContext?: { purchaseState: string }; productLineItem?: { productId: string; productOfferDetails?: { offerId?: string } }[];
	testPurchaseContext?: unknown;
};

let cached: { email: string; token: string; until: number } | undefined;
async function authorization(env: Env) {
	const key = JSON.parse(env.PLAY_SERVICE_ACCOUNT ?? '{}');
	if (cached && cached.email === key.client_email && cached.until > now()) return cached.token;
	const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
		.setProtectedHeader({ alg: 'RS256' }).setIssuer(key.client_email).setAudience(oauth)
		.setIssuedAt().setExpirationTime('50m').sign(await importPKCS8(key.private_key, 'RS256'));
	const res = await fetch(oauth, { method: 'POST', signal: AbortSignal.timeout(5000), body: new URLSearchParams({
		grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion
	}) });
	if (!res.ok) throw new Error('play_auth');
	const data = await res.json<{ access_token: string; expires_in: number }>();
	cached = { email: key.client_email, token: data.access_token, until: now() + data.expires_in - 60 };
	return data.access_token;
}

/** Whether the purchase gives access now. Undefined when Google doesn't know the token, which says nothing about a purchase it confirmed before. */
async function verify(env: Env, user: string, token: string) {
	const id = encodeURIComponent(token);
	const headers = { Authorization: 'Bearer ' + await authorization(env), 'Content-Type': 'application/json' };
	const response = await fetch(publisher + 'productsv2/tokens/' + id, { headers, signal: AbortSignal.timeout(5000) });
	if (response.status === 410 || response.status === 404) {
		await env.DB.prepare('UPDATE play_purchases SET tried=? WHERE user_id=? AND token=?').bind(now(), user, token).run();
		return undefined;
	}
	if (!response.ok) throw new Error('play_unavailable');
	const order = await response.json<Order>();
	if (order.obfuscatedExternalAccountId !== user) return false;
	const item = order.productLineItem?.find(line => line.productId === LIFE);
	if (!item) return false;
	const active = order.purchaseStateContext?.purchaseState === 'PURCHASED';
	if (!active) {
		const final = order.purchaseStateContext?.purchaseState === 'CANCELLED';
		await env.DB.prepare('UPDATE play_purchases SET expires=0,checked=?,tried=?,final=? WHERE user_id=? AND token=?').bind(now(), now(), Number(final), user, token).run();
		return false;
	}
	const ack = order.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
	// The original account owns this token. A retry may refresh it, never move it.
	const saved = await env.DB.prepare(`INSERT INTO play_purchases(token,user_id,product,expires,checked,acknowledged,tried) VALUES(?,?,?,?,?,?,?)
		ON CONFLICT(token) DO UPDATE SET expires=excluded.expires,checked=excluded.checked,acknowledged=excluded.acknowledged,tried=excluded.tried,final=0
		WHERE user_id=excluded.user_id AND product=excluded.product RETURNING user_id`)
		.bind(token, user, LIFE, Number.MAX_SAFE_INTEGER, now(), Number(ack), now()).first();
	if (!saved) return false;
	if (item.productOfferDetails?.offerId === 'launch' && !order.testPurchaseContext) {
		// No limit here: a slow payment can finish after its place went to someone else, and who paid gets the plan.
		await env.DB.prepare('INSERT INTO launch_slots VALUES(?,0,1) ON CONFLICT(user_id) DO UPDATE SET purchased=1').bind(user).run();
	}
	if (!ack) {
		const result = await fetch(publisher + 'products/' + LIFE + '/tokens/' + id + ':acknowledge', { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(5000) });
		if (!result.ok) throw new Error('play_ack');
		await env.DB.prepare('UPDATE play_purchases SET acknowledged=1 WHERE token=? AND user_id=?').bind(token, user).run();
	}
	return true;
}

let pause = 0; // after a failure, so an outage doesn't slow down every request

// Revalidate on use, including from the web.
// Avoid contacting Play on every operation in a sync batch.
export async function access(env: Env, user: string) {
	const { results } = await env.DB.prepare(`SELECT token FROM play_purchases
		WHERE user_id=? AND product=? AND final=0 AND ((checked<? AND tried<?) OR (expires=0 AND tried<?) OR (expires>0 AND acknowledged=0 AND tried<?))
		ORDER BY tried LIMIT 4`).bind(user, LIFE, now() - CHECK, now() - AGAIN, now() - AGAIN, now() - 60).all<{ token: string }>();
	let failed = results.length > 0 && pause > now();
	if (!failed) for (const row of results) {
		try { await verify(env, user, row.token); }
		catch { failed = true; pause = now() + 60; break; }
	}
	// Google's answer sets expires to 0 when a purchase is refunded.
	const bought = await env.DB.prepare('SELECT 1 FROM play_purchases WHERE user_id=? AND product=? AND expires>0 AND checked>=? LIMIT 1')
		.bind(user, LIFE, now() - GRACE).first();
	const grant = await env.DB.prepare('SELECT 1 FROM cloud_grants WHERE user_id=?').bind(user).first();
	const plan = bought || grant ? 'lifetime' : 'free';
	// Not knowing isn't the same as not having paid.
	if (plan === 'free' && failed) throw new Error('play_unavailable');
	return { plan, limit: limits[plan] } as const;
}

export async function billingStatus(env: Env, user: string) {
	// The app still has to show the account, and a way to restore the plan, while Google can't be asked.
	const entitlement = await access(env, user).catch((e) => {
		if (e instanceof Error && e.message === 'play_unavailable') return { plan: 'unknown', limit: 0 } as const;
		throw e;
	});
	// Also here: a full account uploads nothing, so it would never get its space back.
	await cleanPhotos(env, user).catch(() => {});
	const usage = await env.DB.prepare('SELECT COALESCE(SUM(bytes),0) AS bytes FROM photo_uploads WHERE user_id=?').bind(user).first<number>('bytes');
	// One launch price per person, also after a refund. The same rule as when a checkout reserves it.
	const launch = await env.DB.prepare(`SELECT COUNT(*) < 1000 AND NOT EXISTS (SELECT 1 FROM launch_slots WHERE purchased=1 AND user_id=?) AS available
		FROM launch_slots WHERE purchased=1 OR (reserved_until>? AND user_id<>?)`).bind(user, now(), user).first<number>('available');
	return { ...entitlement, used: usage ?? 0, launch: !!launch };
}

export async function billingRequest(env: Env, user: string, path: string, bytes: Uint8Array) {
	if (path === '/api/billing/reserve') {
		// Reserve only when checkout starts. Abandoned checkouts release their slot.
		const slot = await env.DB.prepare(`INSERT INTO launch_slots(user_id,reserved_until)
			SELECT ?,? WHERE (SELECT COUNT(*) FROM launch_slots WHERE purchased=1 OR (reserved_until>? AND user_id<>?)) < 1000
			ON CONFLICT(user_id) DO UPDATE SET reserved_until=excluded.reserved_until WHERE purchased=0 RETURNING user_id`)
			.bind(user, now() + 1800, now(), user).first();
		return Response.json({ launch: !!slot });
	}
	if (path !== '/api/billing/verify') return failure('not_found', 404);
	let receipt;
	try { receipt = JSON.parse(new TextDecoder().decode(bytes)); } catch { return failure('invalid_receipt', 400); }
	const { product, token } = receipt ?? {};
	if (product !== LIFE || typeof token !== 'string' || !/^[a-zA-Z0-9._~-]{1,2048}$/.test(token) || token === '.' || token === '..') return failure('invalid_receipt', 400);
	const attempts = await env.DB.prepare(`INSERT INTO verify_attempts VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET
		count=CASE WHEN since<? THEN 1 ELSE count+1 END, since=CASE WHEN since<? THEN excluded.since ELSE since END RETURNING count`)
		.bind(user, now(), now() - 3600, now() - 3600).first<number>('count');
	if (attempts! > 60) return failure('too_many_requests', 429);
	const active = await verify(env, user, token);
	if (active === undefined) return failure('temporarily_unavailable', 503); // perhaps too new, so the app tries again
	if (!active) return failure('purchase_unverified', 403);
	return Response.json(await billingStatus(env, user));
}
