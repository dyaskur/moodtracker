import { SignJWT, importPKCS8 } from 'jose';
import type { Env } from './index';
import { cleanPhotos } from './photo-cleanup';

const LIFE = 'cloud_lifetime';
const YEAR = 'cloud_premium';
const publisher = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.yaskur.moodtracker/purchases/';
const oauth = 'https://oauth2.googleapis.com/token';
const failure = (error: string, status: number) => Response.json({ error }, { status });
const CHECK = 6 * 60 * 60; // how long a checked purchase is trusted
const AGAIN = 10 * 60; // how soon to ask again about one that is on hold, paused or unknown to Google
const GRACE = 3 * 24 * 60 * 60; // and how long when Google Play can't be reached
const now = () => Math.floor(Date.now() / 1000);
const limits = { free: 0, lifetime: 500_000_000, premium: 5_000_000_000 };
type Product = typeof LIFE | typeof YEAR;
type Receipt = { token: string; product: Product; expires: number; checked: number; acknowledged: number };
type Order = {
	obfuscatedExternalAccountId?: string; acknowledgementState?: string;
	purchaseStateContext?: { purchaseState: string }; productLineItem?: { productId: string; productOfferDetails?: { offerId?: string } }[];
	externalAccountIdentifiers?: { obfuscatedExternalAccountId: string }; subscriptionState?: string;
	linkedPurchaseToken?: string; outOfAppPurchaseContext?: { expiredPurchaseToken?: string; expiredExternalAccountIdentifiers?: { obfuscatedExternalAccountId?: string } };
	lineItems?: { productId: string; expiryTime: string; offerDetails?: { basePlanId: string } }[];
	testPurchase?: unknown; testPurchaseContext?: unknown;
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
async function verify(env: Env, user: string, product: Product, token: string) {
	const lifetime = product === LIFE;
	const type = lifetime ? 'products' : 'subscriptions';
	const id = encodeURIComponent(token);
	const headers = { Authorization: 'Bearer ' + await authorization(env), 'Content-Type': 'application/json' };
	const response = await fetch(publisher + type + 'v2/tokens/' + id, { headers, signal: AbortSignal.timeout(5000) });
	if (response.status === 410 && !lifetime) { // a subscription that ended over 60 days ago
		await env.DB.prepare('UPDATE play_purchases SET expires=0,checked=?,tried=?,final=1 WHERE user_id=? AND token=?').bind(now(), now(), user, token).run();
		return false;
	}
	if (response.status === 410 || response.status === 404) {
		await env.DB.prepare('UPDATE play_purchases SET tried=? WHERE user_id=? AND token=?').bind(now(), user, token).run();
		return undefined;
	}
	if (!response.ok) throw new Error('play_unavailable');
	const order = await response.json<Order>();
	const before = order.outOfAppPurchaseContext;
	let owner = lifetime ? order.obfuscatedExternalAccountId : order.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? before?.expiredExternalAccountIdentifiers?.obfuscatedExternalAccountId;
	// Subscribing again in the Play Store skips our checkout, so Google names only the earlier owner or purchase, and only until it is acknowledged.
	if (!owner && !lifetime) owner = await env.DB.prepare('SELECT user_id FROM play_purchases WHERE token IN (?,?,?) ORDER BY token=? DESC LIMIT 1')
		.bind(token, order.linkedPurchaseToken ?? token, before?.expiredPurchaseToken ?? token, token).first<string>('user_id') ?? undefined;
	if (owner !== user) return false;
	const item = order.productLineItem?.find(line => line.productId === LIFE);
	const subscription = order.lineItems?.find(line => line.productId === YEAR && line.offerDetails?.basePlanId === 'annual');
	if (lifetime ? !item : !subscription) return false;
	const valid = lifetime ? order.purchaseStateContext?.purchaseState === 'PURCHASED' :
		['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(order.subscriptionState ?? '');
	const expires = lifetime ? Number.MAX_SAFE_INTEGER : Math.floor(Date.parse(subscription!.expiryTime) / 1000);
	const active = valid && expires > now();
	if (!active) {
		const final = lifetime ? order.purchaseStateContext?.purchaseState === 'CANCELLED' : order.subscriptionState === 'SUBSCRIPTION_STATE_EXPIRED';
		await env.DB.prepare('UPDATE play_purchases SET expires=0,checked=?,tried=?,final=? WHERE user_id=? AND token=?').bind(now(), now(), Number(final), user, token).run();
		return false;
	}
	const ack = order.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
	// The original account owns this token. A retry may refresh it, never move it.
	const saved = await env.DB.prepare(`INSERT INTO play_purchases(token,user_id,product,expires,checked,acknowledged,tried) VALUES(?,?,?,?,?,?,?)
		ON CONFLICT(token) DO UPDATE SET expires=excluded.expires,checked=excluded.checked,acknowledged=excluded.acknowledged,tried=excluded.tried,final=0
		WHERE user_id=excluded.user_id AND product=excluded.product RETURNING user_id`)
		.bind(token, user, product, expires, now(), Number(ack), now()).first();
	if (!saved) return false;
	if (item?.productOfferDetails?.offerId === 'launch' && !order.testPurchaseContext) {
		// No limit here: a slow payment can finish after its place went to someone else, and who paid gets the plan.
		await env.DB.prepare('INSERT INTO launch_slots VALUES(?,0,1) ON CONFLICT(user_id) DO UPDATE SET purchased=1').bind(user).run();
	}
	if (!ack) {
		const result = await fetch(publisher + type + '/' + product + '/tokens/' + id + ':acknowledge', { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(5000) });
		if (!result.ok) throw new Error('play_ack');
		await env.DB.prepare('UPDATE play_purchases SET acknowledged=1 WHERE token=? AND user_id=?').bind(token, user).run();
	}
	return true;
}

let pause = 0; // after a failure, so an outage doesn't slow down every request

// Revalidate on use, including from the web. A cancellation stays active through its paid period.
// Avoid contacting Play on every operation in a sync batch.
export async function access(env: Env, user: string) {
	const { results } = await env.DB.prepare(`SELECT token,product,expires,checked,acknowledged FROM play_purchases
		WHERE user_id=? AND final=0 AND ((checked<? AND tried<?) OR (expires=0 AND tried<?) OR (expires>0 AND (expires<=? OR acknowledged=0) AND tried<?))
		ORDER BY tried LIMIT 4`).bind(user, now() - CHECK, now() - AGAIN, now() - AGAIN, now(), now() - 60).all<Receipt>();
	let failed = results.length > 0 && pause > now();
	if (!failed) for (const row of results) {
		try { await verify(env, user, row.product, row.token); }
		catch { failed = true; pause = now() + 60; break; }
	}
	// Google's answer sets expires to 0 when it ended. A past date only means that a renewal couldn't be checked yet.
	const best = await env.DB.prepare(`SELECT product,expires FROM play_purchases WHERE user_id=? AND expires>0 AND checked>=?
		ORDER BY product=? DESC, expires DESC LIMIT 1`).bind(user, now() - GRACE, YEAR).first<Receipt>();
	const grant = await env.DB.prepare('SELECT plan FROM cloud_grants WHERE user_id=?').bind(user).first<'lifetime' | 'premium'>('plan');
	const bought = best?.product === YEAR;
	const plan = bought || grant === 'premium' ? 'premium' : best || grant ? 'lifetime' : 'free';
	// Not knowing isn't the same as not having paid.
	if (plan === 'free' && failed) throw new Error('play_unavailable');
	return { plan, limit: limits[plan], expires: bought ? best!.expires : null } as const;
}

export async function billingStatus(env: Env, user: string) {
	// The app still has to show the account, and a way to restore or manage the plan, while Google can't be asked.
	const entitlement = await access(env, user).catch((e) => {
		if (e instanceof Error && e.message === 'play_unavailable') return { plan: 'unknown', limit: 0, expires: null } as const;
		throw e;
	});
	const held = entitlement.plan !== 'premium' && !!await env.DB.prepare('SELECT 1 FROM play_purchases WHERE user_id=? AND product=? AND expires=0 AND final=0 LIMIT 1').bind(user, YEAR).first();
	// Also here: a full account uploads nothing, so it would never get its space back.
	await cleanPhotos(env, user).catch(() => {});
	const usage = await env.DB.prepare('SELECT COALESCE(SUM(bytes),0) AS bytes FROM photo_uploads WHERE user_id=?').bind(user).first<number>('bytes');
	// One launch price per person, also after a refund. The same rule as when a checkout reserves it.
	const launch = await env.DB.prepare(`SELECT COUNT(*) < 1000 AND NOT EXISTS (SELECT 1 FROM launch_slots WHERE purchased=1 AND user_id=?) AS available
		FROM launch_slots WHERE purchased=1 OR (reserved_until>? AND user_id<>?)`).bind(user, now(), user).first<number>('available');
	return { ...entitlement, held, used: usage ?? 0, launch: !!launch };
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
	if (![LIFE, YEAR].includes(product) || typeof token !== 'string' || !/^[a-zA-Z0-9._~-]{1,2048}$/.test(token) || token === '.' || token === '..') return failure('invalid_receipt', 400);
	const attempts = await env.DB.prepare(`INSERT INTO verify_attempts VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET
		count=CASE WHEN since<? THEN 1 ELSE count+1 END, since=CASE WHEN since<? THEN excluded.since ELSE since END RETURNING count`)
		.bind(user, now(), now() - 3600, now() - 3600).first<number>('count');
	if (attempts! > 60) return failure('too_many_requests', 429);
	const active = await verify(env, user, product, token);
	if (active === undefined) return failure('temporarily_unavailable', 503); // perhaps too new, so the app tries again
	if (!active) return failure('purchase_unverified', 403);
	return Response.json(await billingStatus(env, user));
}
