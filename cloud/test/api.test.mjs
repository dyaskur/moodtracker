import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Miniflare } from 'miniflare';

const origin = 'https://moodtracker.test';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const base64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const entry = (date, note, photos = []) => ({ date, mood: 3, note, photos, icons: [], scales: {}, updatedAt: 1 });

async function app(t, configured = true, appOrigin = origin, bundle = 'dist/index.js', play, paidSchema = true, origins = appOrigin) {
	const origin = appOrigin;
	let exchanges = 0;
	const challenges = new Set();
	const delayedExchanges = new Map();
	function delayExchange(code) {
		const started = Promise.withResolvers();
		const released = Promise.withResolvers();
		delayedExchanges.set(code, { started, released });
		return { started: started.promise, release: released.resolve };
	}
	const mf = new Miniflare({
		workers: [{ config: {
			name: 'api', compatibilityDate: '2026-12-01',
			manifest: { mainModule: 'index.js', modules: { 'index.js': { type: 'esm', contents: await readFile(bundle, 'utf8') } } },
			env: {
				DB: { type: 'd1', id: 'test-db' }, PHOTOS: { type: 'r2', name: 'test-photos' },
				...(play && { PLAY_BILLING: { type: 'json', value: 'on' }, PLAY_SERVICE_ACCOUNT: { type: 'json', value: JSON.stringify({
					client_email: 'service@example.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
				}) } }),
				APP_ORIGIN: { type: 'json', value: origins },
				...(configured ? { GOOGLE_CLIENT_ID: { type: 'json', value: 'test-client' }, GOOGLE_CLIENT_SECRET: { type: 'json', value: 'test-secret' } } : {})
			}
		}, dev: { outboundService: { type: 'fetcher', handler: async (request) => {
			const url = new URL(request.url);
			if (play && url.hostname === 'androidpublisher.googleapis.com') {
				assert.equal(request.headers.get('Authorization'), 'Bearer test-publisher');
				return play(url.pathname, request.method);
			}
			if (play && url.href === 'https://oauth2.googleapis.com/token' && (await request.clone().text()).includes('assertion=')) {
				return Response.json({ access_token: 'test-publisher', expires_in: 3600 });
			}
			if (url.href === 'https://oauth2.googleapis.com/token') {
				exchanges++;
				const form = new URLSearchParams(await request.text());
				assert.equal(form.get('client_id'), 'test-client');
				assert.equal(form.get('redirect_uri'), `${origin}/api/auth/callback`);
				assert.ok(challenges.has(createHash('sha256').update(form.get('code_verifier')).digest('base64url')));
				const sub = form.get('code');
				const delay = delayedExchanges.get(sub);
				if (delay) {
					delayedExchanges.delete(sub);
					delay.started.resolve();
					await delay.released.promise;
				}
				if (sub === 'denied') return Response.json({ error: 'invalid_grant' }, { status: 400 });
				const payload = `${base64({ alg: 'RS256', kid: 'test' })}.${base64({ iss: 'https://accounts.google.com', sub, aud: 'test-client', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300 })}`;
				return Response.json({ access_token: sub, token_type: 'Bearer', expires_in: 300, id_token: `${payload}.${sign('RSA-SHA256', Buffer.from(payload), privateKey).toString('base64url')}` });
			}
			if (url.href === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), alg: 'RS256', use: 'sig', kid: 'test' }] });
			if (url.href === 'https://openidconnect.googleapis.com/v1/userinfo') {
				const sub = request.headers.get('Authorization').slice(7);
				return Response.json({ sub: sub === 'mismatch' ? 'other-person' : sub, email: `${sub}@example.test`, email_verified: sub !== 'unverified' });
			}
			throw new Error(`Unexpected network request: ${url}`);
		} } } }]
	});
	t.after(() => mf.dispose());
	const db = await mf.getD1Database('DB');
	// D1 exec is line oriented; prepare each whole trigger as one statement.
	const migrate = async (file) => {
		const migration = (await readFile(`migrations/${file}`, 'utf8')).replace(/--.*$/gm, '');
		for (const sql of migration.match(/CREATE TRIGGER[\s\S]*?END;|(?:CREATE (?:TABLE|INDEX)|INSERT)[\s\S]*?;|PRAGMA[^;]*;/g)) await db.prepare(sql).run();
	};
	await migrate('0001_sync.sql');
	if (paidSchema) await migrate('0002_play.sql');
	const call = (path, cookie, options = {}) => mf.dispatchFetch(`${origin}${path}`, { ...options, redirect: 'manual', headers: { ...(cookie ? { Cookie: cookie } : {}), ...(options.method && options.method !== 'GET' ? { Origin: origin } : {}), ...options.headers } });
	async function start() {
		const response = await call('/api/auth/google');
		assert.equal(response.status, 302);
		const redirect = new URL(response.headers.get('Location'));
		assert.equal(redirect.origin, 'https://accounts.google.com');
		assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');
		assert.equal(redirect.searchParams.get('scope'), 'openid email');
		challenges.add(redirect.searchParams.get('code_challenge'));
		return { cookie: response.headers.get('Set-Cookie').split(';')[0], state: redirect.searchParams.get('state') };
	}
	async function login(sub) {
		const { cookie, state } = await start();
		const response = await call(`/api/auth/callback?code=${sub}&state=${state}`, cookie);
		assert.equal(response.headers.get('Location'), `${origin}/settings?sync=connected`);
		const secure = origin.startsWith('https:');
		const set = response.headers.getSetCookie().find((value) => value.startsWith(`${secure ? '__Host-' : ''}moodtracker_session=`));
		assert.match(set, /HttpOnly; SameSite=Lax; Path=\/; Max-Age=2592000/);
		assert.equal(set.endsWith('; Secure'), secure);
		return set.split(';')[0];
	}
	const push = (cookie, operationId, id, baseRevision, data, kind = 'entries') => call('/api/operations', cookie, { method: 'POST', body: JSON.stringify({ operationId, kind, id, baseRevision, data }) });
	return { mf, db, migrate, call, challenges, start, login, push, delayExchange, exchanges: () => exchanges };
}

test('the production Pages bundle supports Google login and sync only under /api', async (t) => {
	const routes = JSON.parse(await readFile('dist/pages-routes.json', 'utf8'));
	assert.deepEqual(routes.include, ['/api/*']);
	assert.deepEqual(routes.exclude, []);
	const a = await app(t, true, origin, 'dist/pages/index.js');
	assert.deepEqual(await (await a.call('/api/session')).json(), { account: null });
	assert.equal((await a.call('/api/changes?cursor=0')).status, 401);
	const cookie = await a.login('pages-user');
	assert.equal((await a.call('/api/session', cookie)).status, 200);
	const saved = await a.push(cookie, 'pages-operation', '2026-12-27', 0, entry('2026-12-27', 'Through Pages'));
	assert.equal(saved.status, 200);
	const changes = await (await a.call('/api/changes?cursor=0', cookie)).json();
	assert.equal(changes.changes[0].data.note, 'Through Pages');
});

test('Google identity, single-use state, session expiry and logout', async (t) => {
	const a = await app(t);
	assert.deepEqual(await (await a.call('/api/session')).json(), { account: null });
	const first = await a.start();
	assert.match((await a.call(`/api/auth/callback?code=alice&state=${first.state}`, 'wrong=cookie')).headers.get('Location'), /login_failed/);
	assert.equal(a.exchanges(), 0);
	const older = await a.start();
	const newer = await a.start();
	for (const state of [older.state, '', 'x'.repeat(201)]) {
		const rejected = await a.call(`/api/auth/callback?code=alice&state=${state}`, newer.cookie);
		assert.match(rejected.headers.get('Location'), /login_failed/);
		assert.equal(rejected.headers.get('Set-Cookie'), null); // an old tab must not clear the newer tab's cookie
	}
	const newerResult = await a.call(`/api/auth/callback?code=alice&state=${newer.state}`, newer.cookie);
	assert.match(newerResult.headers.get('Location'), /connected/);
	assert.ok(newerResult.headers.getSetCookie().some((value) => value.startsWith(`${newer.cookie.split('=')[0]}=;`) && value.includes('Max-Age=0')));
	const callback = `/api/auth/callback?code=alice&state=${first.state}`;
	const connected = await a.call(callback, first.cookie);
	assert.match(connected.headers.get('Location'), /connected/);
	assert.match((await a.call(callback, first.cookie)).headers.get('Location'), /login_failed/);
	assert.equal(a.exchanges(), 2);
	for (const sub of ['denied', 'mismatch', 'unverified']) {
		const attempt = await a.start();
		assert.match((await a.call(`/api/auth/callback?code=${sub}&state=${attempt.state}`, attempt.cookie)).headers.get('Location'), /login_failed/);
	}
	const alice = await a.login('alice');
	const again = await a.login('alice');
	const identity = await (await a.call('/api/session', alice)).json();
	assert.equal(identity.account.email, 'alice@example.test');
	assert.deepEqual(await (await a.call('/api/session', again)).json(), identity);
	assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
	assert.equal((await a.call('/api/auth/logout', alice, { method: 'POST', headers: { Origin: 'https://evil.test' } })).status, 403);
	assert.equal((await a.call('/api/session', alice)).status, 200);
	assert.equal((await a.call('/api/auth/logout', alice, { method: 'POST' })).status, 204);
	assert.deepEqual(await (await a.call('/api/session', alice)).json(), { account: null });
	assert.equal((await a.call('/api/session', again)).status, 200);
	await a.db.prepare('UPDATE sessions SET expires_at = 0 WHERE token_hash = ?').bind(digest(again.split('=')[1])).run();
	assert.deepEqual(await (await a.call('/api/session', again)).json(), { account: null });
	const expired = await a.start();
	await a.db.prepare('UPDATE oauth_attempts SET expires_at = 0').run();
	assert.match((await a.call(`/api/auth/callback?code=alice&state=${expired.state}`, expired.cookie)).headers.get('Location'), /login_failed/);
	const local = await app(t, true, 'http://localhost:8787');
	assert.equal((await local.call('/api/session', await local.login('local-user'))).status, 200);
});

test('callbacks finishing after a newer login starts clear only their own attempt cookie', { timeout: 30000 }, async (t) => {
	const a = await app(t);
	for (const sub of ['alice', 'denied', 'mismatch', 'unverified']) {
		const older = await a.start();
		const jar = new Map([older.cookie.split('=')]);
		const delay = a.delayExchange(sub);
		const pending = a.call(`/api/auth/callback?code=${sub}&state=${older.state}`, older.cookie);
		// Wait until A has passed cookie/state checks and is exchanging its code.
		await delay.started;
		let newer;
		try {
			newer = await a.start();
			jar.set(...newer.cookie.split('='));
		} finally {
			delay.release();
		}
		const response = await pending;
		assert.match(response.headers.get('Location'), sub === 'alice' ? /connected/ : /login_failed/);
		const cleared = response.headers.getSetCookie().filter((value) => value.includes('Max-Age=0'));
		assert.equal(cleared.length, 1);
		assert.equal(cleared[0].split(';')[0], `${older.cookie.split('=')[0]}=`);
		// Apply A's late response as a browser would, including its cookie deletions.
		for (const set of response.headers.getSetCookie()) {
			const [name, value] = set.split(';')[0].split('=');
			if (set.includes('Max-Age=0')) jar.delete(name);
			else jar.set(name, value);
		}
		assert.equal(jar.get(newer.cookie.split('=')[0]), newer.state);
		assert.equal(jar.has(older.cookie.split('=')[0]), false);
		const result = await a.call(`/api/auth/callback?code=alice&state=${newer.state}`, [...jar].map(([name, value]) => `${name}=${value}`).join('; '));
		assert.match(result.headers.get('Location'), /connected/);
	}
	assert.equal(a.exchanges(), 8);
});

test('two-device edits preserve the loser; retries and deletions never overwrite later data', async (t) => {
	const a = await app(t);
	const alice = await a.login('alice');
	const otherDevice = await a.login('alice');
	const date = '2026-12-27';
	const initial = entry(date, 'first note');
	await a.db.prepare("CREATE TRIGGER fail_write BEFORE INSERT ON changes BEGIN SELECT RAISE(ABORT, 'simulated storage failure'); END;").run();
	assert.equal((await a.push(alice, 'create', date, 0, initial)).status, 503);
	assert.deepEqual((await (await a.call('/api/changes', alice)).json()).changes, []);
	assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM operations').first()).n, 0);
	assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM records').first()).n, 0);
	await a.db.prepare('DROP TRIGGER fail_write').run();
	const first = await a.push(alice, 'create', date, 0, initial);
	assert.equal(first.status, 200);
	assert.deepEqual(await first.json(), { status: 'applied', record: { kind: 'entries', id: date, revision: 1, data: initial } });
	const edits = await Promise.all([
		a.push(alice, 'edit-a', date, 1, entry(date, 'morning note')),
		a.push(otherDevice, 'edit-b', date, 1, entry(date, 'evening note'))
	]);
	assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
	const winner = await edits.find((r) => r.status === 200).json();
	const conflict = await edits.find((r) => r.status === 409).json();
	assert.equal(conflict.status, 'conflict');
	assert.deepEqual(conflict.record, winner.record);
	assert.equal(winner.record.revision, 2);
	const retry = await a.push(alice, 'create', date, 0, initial);
	assert.equal((await retry.json()).record.revision, 1);
	assert.equal((await a.push(alice, 'create', date, 0, entry(date, 'different payload'))).status, 409);
	const changes = await (await a.call('/api/changes', otherDevice)).json();
	assert.equal(changes.changes.length, 1);
	assert.equal(changes.changes[0].data.note, winner.record.data.note);
	const deleted = await a.push(alice, 'delete', date, 2, null);
	assert.deepEqual((await deleted.json()).record, { kind: 'entries', id: date, revision: 3, data: null });
	const stale = await a.push(otherDevice, 'offline-edit', date, 2, entry(date, 'offline note'));
	assert.equal(stale.status, 409);
	assert.equal((await stale.json()).record.data, null);
	const tail = await (await a.call(`/api/changes?cursor=${changes.cursor}`, alice)).json();
	assert.equal(tail.changes.length, 1);
	assert.equal(tail.changes[0].data, null);
	// A conflict remains recoverable server-side even if that device closes before reading its response.
	const saved = await a.db.prepare('SELECT request, result FROM operations WHERE user_id = ? AND id = ?').bind((await (await a.call('/api/session', alice)).json()).account.id, 'offline-edit').first();
	assert.equal(JSON.parse(saved.request).data.note, 'offline note');
	assert.equal(JSON.parse(saved.result).status, 'conflict');
	assert.equal((await a.push(alice, 'resolve', date, 3, entry(date, 'merged deliberately'))).status, 200);
	assert.equal((await a.push(alice, 'missing-base', '2026-12-25', 8, null)).status, 409);
});

test('accounts cannot read or alter each other’s records or immutable photos', async (t) => {
	const a = await app(t);
	const alice = await a.login('alice');
	const bob = await a.login('bob');
	const date = '2026-12-26';
	const image = new Uint8Array([0xff, 0xd8, 0xff, 12, 34]);
	const put = (cookie, bytes = image) => a.call('/api/photos/photo-1', cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: bytes });
	const aliceId = (await (await a.call('/api/session', alice)).json()).account.id;
	// Another tab replaced the session after the client checked it: refuse the old journal's requests.
	assert.equal((await a.call('/api/changes', bob, { headers: { 'X-Moodtracker-Account': aliceId } })).status, 403);
	assert.equal((await a.call('/api/photos/photo-1', bob, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg', 'X-Moodtracker-Account': aliceId }, body: image })).status, 403);
	assert.equal((await a.call('/api/operations', bob, { method: 'POST', headers: { 'X-Moodtracker-Account': aliceId }, body: JSON.stringify({ operationId: 'switched-session', kind: 'entries', id: date, baseRevision: 0, data: entry(date, 'wrong account') }) })).status, 403);
	assert.equal((await a.push(alice, 'photo-day', date, 0, entry(date, 'with photo', ['photo-1']))).status, 409);
	assert.equal((await put(alice)).status, 204);
	assert.equal((await put(alice)).status, 204);
	assert.equal((await put(alice, new Uint8Array([0xff, 0xd8, 0xff, 99]))).status, 409);
	assert.equal((await a.call('/api/photos/photo-1', bob)).status, 404);
	assert.equal((await a.push(bob, 'photo-day', date, 0, entry(date, 'steal reference', ['photo-1']))).status, 409);
	assert.equal((await a.push(alice, 'photo-day', date, 0, entry(date, 'with photo', ['photo-1']))).status, 200);
	assert.deepEqual((await (await a.call('/api/changes', bob)).json()).changes, []);
	assert.equal((await a.push(bob, 'photo-day', date, 0, entry(date, 'bob note'))).status, 200);
	assert.equal((await (await a.call('/api/changes', alice)).json()).changes[0].data.note, 'with photo');
	const download = await a.call('/api/photos/photo-1', alice);
	assert.equal(download.headers.get('Cache-Control'), 'no-store');
	assert.deepEqual(new Uint8Array(await download.arrayBuffer()), image);
	assert.equal((await put(bob, new Uint8Array([0xff, 0xd8, 0xff, 66]))).status, 204);
	assert.deepEqual(new Uint8Array(await (await a.call('/api/photos/photo-1', alice)).arrayBuffer()), image);
});

test('upload reservations bound orphan bytes across concurrent requests and preserve retries', async (t) => {
	const a = await app(t);
	const alice = await a.login('alice');
	const bob = await a.login('bob');
	const aliceId = (await (await a.call('/api/session', alice)).json()).account.id;
	const bobId = (await (await a.call('/api/session', bob)).json()).account.id;
	const image = new Uint8Array([0xff, 0xd8, 0xff, 19]);
	const put = (cookie, id) => a.call(`/api/photos/${id}`, cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: image });
	const reserve = (user, id, bytes) => a.db.prepare('INSERT INTO photo_uploads VALUES (?, ?, ?)').bind(user, id, bytes).run();
	await reserve(aliceId, 'reserved', 104857600 - image.length);
	const results = await Promise.all(['last-a', 'last-b'].map((id) => put(alice, id)));
	assert.deepEqual(results.map((response) => response.status).sort(), [204, 413]);
	const accepted = results[0].status === 204 ? 'last-a' : 'last-b';
	assert.equal((await put(alice, accepted)).status, 204);
	assert.equal((await a.db.prepare('SELECT SUM(bytes) AS n FROM photo_uploads WHERE user_id = ?').bind(aliceId).first()).n, 104857600);
	assert.equal((await put(bob, 'unrelated-account')).status, 204);
	await reserve(bobId, 'global-reserved', 1073741824 - 104857600 - image.length);
	const charlie = await a.login('charlie');
	assert.equal((await put(charlie, 'global-refused')).status, 413);
	assert.equal((await put(alice, accepted)).status, 204);
	assert.equal((await a.call('/api/photos/global-refused', charlie)).status, 404);
	// Tiny objects cannot bypass the separate object-count budget.
	await a.db.prepare('DELETE FROM photo_uploads').run();
	await a.db.prepare(`WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x < 1000)
		INSERT INTO photo_uploads SELECT ?, 'tiny-' || x, 3 FROM n`).bind(aliceId).run();
	assert.equal((await put(alice, 'too-many')).status, 413);
	assert.equal((await put(bob, 'another-account')).status, 204);
});

test('change pagination has no gaps and all record kinds use revisions', async (t) => {
	const a = await app(t);
	const alice = await a.login('alice');
	const bob = await a.login('bob');
	for (let i = 0; i < 103; i++) {
		const response = await a.push(alice, `op-${i}`, `id-${i}`, 0, { id: `id-${i}`, name: `med-${i}`, dose: '', perDay: 1, order: i }, 'meds');
		assert.equal(response.status, 200);
		if (i === 50) assert.equal((await a.push(bob, 'other', 'id-50', 0, { id: 'id-50', name: 'other-account', dose: '', perDay: 1, order: 0 }, 'meds')).status, 200);
	}
	const page1 = await (await a.call('/api/changes', alice)).json();
	assert.equal(page1.changes.length, 100);
	assert.equal(page1.hasMore, true);
	const page2 = await (await a.call(`/api/changes?cursor=${page1.cursor}`, alice)).json();
	assert.equal(page2.changes.length, 3);
	assert.equal(page2.hasMore, false);
	assert.deepEqual([...page1.changes, ...page2.changes].map((r) => r.id), Array.from({ length: 103 }, (_, i) => `id-${i}`));
	assert.deepEqual((await (await a.call(`/api/changes?cursor=${page2.cursor}`, alice)).json()).changes, []);
	for (const [kind, id, data] of [
		['blocks', 'test', { id: 'test', name: 'custom block', kind: 'icons', icons: [], order: 0 }],
		['goals', 'hobbies.walk', { id: 'hobbies.walk', times: 3, period: 'week', order: 0 }],
		['plan', 'warning', { id: 'warning', value: 'Early warning signs' }],
		['settings', 'preferences', { language: 'id', theme: 'dark', beans: 'classic', weekStart: 0, conditions: [], scales: [], sleepTimes: false, noteFont: 'sans' }]
	]) {
		assert.equal((await a.push(alice, kind, id, 0, data, kind)).status, 200);
		assert.equal((await a.push(alice, `${kind}-delete`, id, 1, null, kind)).status, 200);
	}
});

test('invalid requests and oversized streams cannot create cloud records', async (t) => {
	const a = await app(t, false);
	assert.equal((await a.call('/api/auth/google')).status, 503);
	const token = 'a'.repeat(64);
	await a.db.prepare('INSERT INTO users VALUES (?, ?, ?)').bind('test-user', 'test-sub', 'test@example.test').run();
	await a.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(digest(token), 'test-user', Math.floor(Date.now() / 1000) + 600).run();
	const cookie = `__Host-moodtracker_session=${token}`;
	assert.equal((await a.call('/api/changes?cursor=-1', cookie)).status, 400);
	assert.equal((await a.call('/api/changes?cursor=1.5', cookie)).status, 400);
	assert.equal((await a.call('/api/operations', cookie, { method: 'POST', body: '{' })).status, 400);
	assert.equal((await a.push(cookie, 'bad', '2026-12-27', 0, entry('2026-12-26', 'wrong id'))).status, 400);
	assert.equal((await a.push(cookie, 'bad', '../another-account', 0, {})).status, 400);
	assert.equal((await a.push(cookie, 'bad', 'safe-id', 0, {}, 'pin')).status, 400);
	assert.equal((await a.push(cookie, 'bad', 'preferences', 0, { pin: '1234' }, 'settings')).status, 400);
	assert.equal((await a.push(cookie, 'bad', 'warning', 0, { id: 'safer', value: 'wrong key' }, 'plan')).status, 400);
	assert.equal((await a.push(cookie, 'bad', 'med-1', 0, { id: 'med-2' }, 'meds')).status, 400);
	for (const data of [ { ...entry('2026-12-27', ''), note: 123 }, { ...entry('2026-12-27', ''), sleep: [{ minutes: -1 }] }, { ...entry('2026-12-27', ''), scales: { elevated: 4 } } ]) {
		assert.equal((await a.push(cookie, 'invalid-data', '2026-12-27', 0, data)).status, 400);
	}
	assert.equal((await a.push(cookie, 'dotted.operation', 'hobbies.walk', 0, { id: 'hobbies.walk' }, 'goals')).status, 400);
	assert.equal((await a.push(cookie, 'bad', '../walk', 0, { id: '../walk' }, 'goals')).status, 400);
	assert.equal((await a.push(cookie, 'bad', '2026-12-27', 0, entry('2026-12-27', 'invalid photo ID', ['photo.dot']))).status, 400);
	assert.equal((await a.call('/api/photos/photo.dot', cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([0xff, 0xd8, 0xff]) })).status, 404);
	assert.equal((await a.call('/api/operations', cookie, { method: 'POST', headers: { Origin: 'https://evil.test' }, body: '{}' })).status, 403);
	assert.equal((await a.call('/api/operations', cookie, { method: 'POST', body: 'x'.repeat(256 * 1024 + 1) })).status, 413);
	assert.equal((await a.call('/api/photos/huge', cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(5 * 1024 * 1024 + 1) })).status, 413);
	assert.equal((await a.call('/api/photos/not-jpeg', cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: 'not a picture' })).status, 415);
	assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM records').first()).n, 0);
	// Emulate a record admitted by an older server; a valid correction must repair fresh-device sync.
	await a.db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?)').bind('test-user', 'entries', '2026-12-27', 1, JSON.stringify({ date: '2026-12-27', note: 123 }), 'legacy').run();
	assert.equal((await a.push(cookie, 'repair', '2026-12-27', 1, entry('2026-12-27', 'Corrected legacy record'))).status, 200);
	const repaired = await (await a.call('/api/changes', cookie)).json();
	assert.deepEqual(repaired.changes.map(({ revision, data }) => ({ revision, note: data.note })), [{ revision: 2, note: 'Corrected legacy record' }]);
});

test('while the website moves, both addresses work and keep their own login', async (t) => {
	const old = 'https://old.moodtracker.test';
	const a = await app(t, true, origin, undefined, undefined, true, `${origin} ${old}`);
	const alice = await a.login('alice');
	const at = (address, path, options = {}) => a.mf.dispatchFetch(address + path, { ...options, redirect: 'manual' });
	for (const address of [origin, old]) {
		assert.equal(new URL((await at(address, '/api/auth/google')).headers.get('Location')).searchParams.get('redirect_uri'), `${address}/api/auth/callback`);
		assert.equal((await (await at(address, '/api/session', { headers: { Cookie: alice } })).json()).account.email, 'alice@example.test');
	}
	assert.equal((await at('https://evil.test', '/api/session')).status, 403);
	assert.equal((await at(old, '/api/auth/logout', { method: 'POST', headers: { Cookie: alice, Origin: origin } })).status, 403); // one can't act for the other
	assert.equal((await at(old, '/api/auth/logout', { method: 'POST', headers: { Cookie: alice, Origin: old } })).status, 204);
});

test('the phone app logs in through the browser and syncs with a bearer token', async (t) => {
	const a = await app(t);
	const phone = 'https://localhost';
	const verifier = 'a1'.repeat(32);
	const begin = async (challenge = digest(verifier)) => {
		const response = await a.call(`/api/auth/google?app=${challenge}`, undefined, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
		assert.equal(response.status, 302);
		const google = new URL(response.headers.get('Location'));
		assert.equal(google.searchParams.get('prompt'), 'select_account');
		a.challenges.add(google.searchParams.get('code_challenge'));
		return { cookie: response.headers.get('Set-Cookie').split(';')[0], state: google.searchParams.get('state') };
	};
	const finish = async (sub, { cookie, state }) => {
		const response = await a.call(`/api/auth/callback?code=${sub}&state=${state}`, cookie);
		assert.equal(response.status, 200);
		assert.ok(!response.headers.getSetCookie().some((value) => value.includes('session=')));
		const html = await response.text();
		assert.equal(html.split('com.yaskur.moodtracker://auth?').length, 3); // the redirect and the button
		return /com\.yaskur\.moodtracker:\/\/auth\?([^"]+)"/.exec(html)[1];
	};
	const code = async (sub) => (await finish(sub, await begin())).replace('code=', '');
	const post = (path, body, headers = {}) => a.call(path, undefined, { method: 'POST', body, headers: { Origin: phone, ...headers } });
	const trade = (code, secret = verifier) => post('/api/auth/app', JSON.stringify({ code, verifier: secret }));

	for (const bad of ['', 'short', 'A1'.repeat(32)]) assert.equal((await a.call(`/api/auth/google?app=${bad}`)).status, 400);
	assert.equal((await a.call('/api/auth/google', undefined, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
	assert.equal(await finish('denied', await begin()), 'error=login_failed');
	assert.equal(await finish('unverified', await begin()), 'error=login_failed');

	const stolen = await code('alice');
	assert.equal((await trade(stolen, 'b2'.repeat(32))).status, 400);
	assert.equal((await trade(stolen)).status, 400); // and it can't be tried again
	const late = await code('alice');
	await a.db.prepare('UPDATE oauth_attempts SET expires_at = 0').run();
	assert.equal((await trade(late)).status, 400);
	// The state of a login that has not finished is not a code.
	assert.equal((await trade((await begin()).state)).status, 400);
	for (const body of ['', 'null', '[]', '{}', '{"code":1}']) assert.equal((await post('/api/auth/app', body)).status, 400);
	assert.equal((await post('/api/auth/app', 'x'.repeat(2000))).status, 413);

	const once = await code('alice');
	const traded = await trade(once);
	assert.equal(traded.status, 200);
	assert.equal(traded.headers.get('Access-Control-Allow-Origin'), phone);
	assert.equal(traded.headers.get('Access-Control-Allow-Credentials'), null);
	assert.equal(traded.headers.get('Set-Cookie'), null);
	const { token } = await traded.json();
	assert.equal((await trade(once)).status, 400);

	const bearer = { Origin: phone, Authorization: `Bearer ${token}` };
	const web = await a.login('alice');
	const { account } = await (await a.call('/api/session', undefined, { headers: bearer })).json();
	assert.deepEqual(await (await a.call('/api/session', web)).json(), { account }); // the same person on both
	const operation = JSON.stringify({ operationId: 'phone-1', kind: 'entries', id: '2026-12-30', baseRevision: 0, data: entry('2026-12-30', 'From the phone') });
	assert.equal((await post('/api/operations', operation, { ...bearer, 'X-Moodtracker-Account': account.id })).status, 200);
	assert.equal((await (await a.call('/api/changes?cursor=0', web)).json()).changes[0].data.note, 'From the phone');

	const preflight = await a.call('/api/operations', undefined, { method: 'OPTIONS', headers: { Origin: phone } });
	assert.equal(preflight.status, 204);
	assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
	// Cookies never sign in the app's origin, tokens never sign in others, and others get no CORS.
	assert.deepEqual(await (await a.call('/api/session', web, { headers: { Origin: phone } })).json(), { account: null });
	assert.equal((await a.call('/api/operations', web, { method: 'POST', body: operation, headers: { Origin: phone } })).status, 401);
	assert.deepEqual(await (await a.call('/api/session', undefined, { headers: { Authorization: bearer.Authorization } })).json(), { account: null });
	for (const other of ['https://evil.test', 'http://localhost', 'null']) {
		const refused = await a.call('/api/operations', undefined, { method: 'OPTIONS', headers: { Origin: other, Authorization: bearer.Authorization } });
		assert.equal(refused.status, 403);
		assert.equal(refused.headers.get('Access-Control-Allow-Origin'), null);
	}
	assert.equal((await post('/api/auth/logout', undefined, bearer)).status, 204);
	assert.deepEqual(await (await a.call('/api/session', undefined, { headers: bearer })).json(), { account: null });
	assert.deepEqual(await (await a.call('/api/session', web)).json(), { account });
});

test("Android's account picker signs in to the same journal, and its answer works once", async (t) => {
	const a = await app(t);
	const phone = 'https://localhost';
	const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
	const post = (path, body, headers = {}) => a.call(path, undefined, { method: 'POST', body, headers: { Origin: phone, ...headers } });
	const start = async () => {
		const response = await post('/api/auth/native/start');
		assert.equal(response.status, 200);
		const { nonce, clientId } = await response.json();
		assert.equal(clientId, 'test-client');
		return nonce;
	};
	const seconds = Math.floor(Date.now() / 1000);
	const signed = (nonce, claims = {}, key = privateKey, header = {}) => {
		const payload = `${base64({ alg: 'RS256', kid: 'test', ...header })}.${base64({ iss: 'https://accounts.google.com', sub: 'alice', aud: 'test-client', azp: 'android-client', email: 'alice@example.test', email_verified: true, iat: seconds, exp: seconds + 300, nonce, ...claims })}`;
		return `${payload}.${sign('RSA-SHA256', Buffer.from(payload), key).toString('base64url')}`;
	};
	const trade = (idToken) => post('/api/auth/native', JSON.stringify({ idToken }));

	const nonce = await start();
	for (const bad of [
		signed(nonce, { aud: 'another-app' }), signed(nonce, { iss: 'https://evil.test' }), signed(nonce, { iat: seconds - 900, exp: seconds - 600 }), signed(nonce, { exp: undefined }),
		signed(nonce, { email_verified: false }), signed(nonce, { email: undefined }), signed(nonce, { sub: undefined }), signed(undefined), signed('f'.repeat(64)),
		signed(nonce, {}, other), `${base64({ alg: 'none' })}.${signed(nonce).split('.')[1]}.`, 'x', 1, null
	]) assert.equal((await trade(bad)).status, 400);
	for (const body of ['null', '[]', '{}']) assert.equal((await post('/api/auth/native', body)).status, 400);
	assert.equal((await post('/api/auth/native', '')).status, 400);
	assert.equal((await post('/api/auth/native', 'x'.repeat(9000))).status, 413);
	assert.equal((await a.db.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 0);

	const token = signed(nonce); // none of the refused ones used up the nonce
	const [first, second] = await Promise.all([trade(token), trade(token)]);
	assert.deepEqual([first.status, second.status].sort(), [200, 400]);
	const winner = first.status === 200 ? first : second;
	assert.equal(winner.headers.get('Set-Cookie'), null);
	const bearer = { Origin: phone, Authorization: `Bearer ${(await winner.json()).token}` };
	const { account } = await (await a.call('/api/session', undefined, { headers: bearer })).json();
	assert.deepEqual(await (await a.call('/api/session', await a.login('alice'))).json(), { account }); // the same person as on the website

	const late = await start();
	await a.db.prepare('UPDATE oauth_attempts SET expires_at = 0').run();
	assert.equal((await trade(signed(late))).status, 400);
	// Only for the app. The website has cookies, and never gets a token to keep.
	for (const path of ['/api/auth/native/start', '/api/auth/native']) assert.equal((await post(path, '{}', { Origin: origin })).status, 403);
	const off = await app(t, false);
	assert.equal((await off.call('/api/auth/native/start', undefined, { method: 'POST', headers: { Origin: phone } })).status, 503);
});

test('Play receipts bind to one journal, survive retries and enforce expiry and quotas', async t => {
	let owner, ack = 0, state = 'PURCHASED', sub = 'SUBSCRIPTION_STATE_ACTIVE';
	const a = await app(t, true, origin, 'dist/index.js', (path, method) => {
		if (method === 'POST' && path.endsWith(':acknowledge')) { ack++; return new Response(null, { status: 204 }); }
		if (path.endsWith('/productsv2/tokens/one')) return Response.json({
			obfuscatedExternalAccountId: owner, purchaseStateContext: { purchaseState: state },
			productLineItem: [{ productId: 'cloud_lifetime', productOfferDetails: { offerId: 'launch' } }]
		});
		if (path.endsWith('/subscriptionsv2/tokens/year')) return Response.json({
			externalAccountIdentifiers: { obfuscatedExternalAccountId: owner }, subscriptionState: sub,
			lineItems: [{ productId: 'cloud_premium', offerDetails: { basePlanId: 'annual' }, expiryTime: new Date(Date.now() + 86400000).toISOString() }]
		});
		return new Response(null, { status: 404 });
	});
	const alice = await a.login('alice'), bob = await a.login('bob');
	const session = async cookie => (await a.call('/api/session', cookie)).json();
	owner = (await session(alice)).account.id;
	const buy = async (cookie, product, token) => a.call('/api/billing/verify', cookie, { method: 'POST',
		headers: { 'X-Moodtracker-Account': (await session(cookie)).account.id }, body: JSON.stringify({ product, token }) });
	const date = '2026-12-18';
	assert.equal((await a.call('/api/changes', alice)).status, 402);
	assert.equal((await a.push(alice, 'test', date, 0, entry(date, 'offline'))).status, 402);
	assert.equal((await a.call('/api/photos/id', alice)).status, 402);
	assert.equal((await buy(bob, 'cloud_lifetime', 'one')).status, 403);
	state = 'PENDING';
	assert.equal((await buy(alice, 'cloud_lifetime', 'one')).status, 403);
	assert.equal(ack, 0);
	state = 'PURCHASED';
	assert.equal((await (await buy(alice, 'cloud_lifetime', 'one')).json()).limit, 500000000);
	assert.equal(ack, 1);
	const image = new Uint8Array([255,216,255,19]);
	const upload = () => a.call('/api/photos/test', alice, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: image });
	await a.db.prepare("INSERT INTO photo_uploads VALUES (?, 'old', 499999999)").bind(owner).run();
	assert.equal((await upload()).status, 413);
	const first = await (await a.push(alice, 'test', date, 0, entry(date, 'note'))).json();
	await a.push(alice, 'other', date, 1, entry(date, 'update'));
	assert.deepEqual(await (await a.push(alice, 'test', date, 0, entry(date, 'note'))).json(), first);
	assert.equal((await a.push(alice, 'test', date, 0, entry(date, 'altered'))).status, 409);
	assert.equal((await a.db.prepare('SELECT COUNT(*) n FROM changes').first()).n, 1);
	assert.equal((await (await buy(alice, 'cloud_premium', 'year')).json()).limit, 5000000000);
	assert.equal((await upload()).status, 204);
	sub = 'SUBSCRIPTION_STATE_CANCELED';
	await a.db.prepare('UPDATE play_purchases SET checked=0, tried=0').run();
	assert.equal((await session(alice)).billing.plan, 'premium');
	sub = 'SUBSCRIPTION_STATE_ON_HOLD';
	await a.db.prepare('UPDATE play_purchases SET checked=0, tried=0').run();
	assert.equal((await session(alice)).billing.plan, 'lifetime');
	state = 'CANCELLED';
	await a.db.prepare('UPDATE play_purchases SET checked=0, tried=0').run();
	const refunded = (await session(alice)).billing;
	assert.equal(refunded.plan, 'free');
	assert.equal(refunded.launch, false); // so the app offers the normal price, not one that can't be reserved again
	assert.equal((await session(bob)).billing.launch, true);
	assert.equal((await a.call('/api/changes', alice)).status, 402);
});

test('a hold or a missing answer is not the end, and subscribing again in the Play Store belongs to the earlier owner', async t => {
	let owner, sub = 'SUBSCRIPTION_STATE_ACTIVE', missing = false, acknowledged = false, asked = 0, context;
	const later = () => new Date(Date.now() + 86400000).toISOString();
	const a = await app(t, true, origin, 'dist/index.js', (path, method) => {
		if (method === 'POST') { acknowledged = true; context = undefined; return new Response(null, { status: 204 }); }
		asked++;
		if (missing) return new Response(null, { status: 404 });
		if (path.endsWith('/tokens/life')) return Response.json({ obfuscatedExternalAccountId: owner, purchaseStateContext: { purchaseState: 'PURCHASED' },
			acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', productLineItem: [{ productId: 'cloud_lifetime' }] });
		const again = path.endsWith('/tokens/again');
		return Response.json({ subscriptionState: again ? 'SUBSCRIPTION_STATE_ACTIVE' : sub, lineItems: [{ productId: 'cloud_premium', offerDetails: { basePlanId: 'annual' }, expiryTime: later() }],
			...(again ? { ...(acknowledged && { acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }), ...(context && { outOfAppPurchaseContext: context }) }
				: { acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', externalAccountIdentifiers: { obfuscatedExternalAccountId: owner } }) });
	});
	const alice = await a.login('alice'), bob = await a.login('bob');
	const session = async cookie => (await a.call('/api/session', cookie)).json();
	owner = (await session(alice)).account.id;
	const plan = async () => (await session(alice)).billing.plan;
	const buy = async (cookie, product, token) => (await a.call('/api/billing/verify', cookie, { method: 'POST',
		headers: { 'X-Moodtracker-Account': (await session(cookie)).account.id }, body: JSON.stringify({ product, token }) })).status;
	const wait = seconds => a.db.prepare('UPDATE play_purchases SET checked = checked - ?1, tried = tried - ?1').bind(seconds).run();

	assert.equal(await buy(alice, 'cloud_premium', 'year'), 200);
	sub = 'SUBSCRIPTION_STATE_ON_HOLD';
	await wait(7 * 3600);
	assert.equal(await plan(), 'free');
	asked = 0;
	assert.equal(await plan(), 'free');
	assert.equal(asked, 0); // not at every request
	assert.equal((await session(alice)).billing.held, true);
	sub = 'SUBSCRIPTION_STATE_ACTIVE'; // paid again
	await wait(601);
	assert.equal(await plan(), 'premium');

	sub = 'SUBSCRIPTION_STATE_EXPIRED';
	await wait(7 * 3600);
	assert.equal(await plan(), 'free');
	await wait(86400);
	asked = 0;
	assert.equal(await plan(), 'free');
	assert.equal(asked, 0); // over for good
	for (context of [{ expiredPurchaseToken: 'year' }, { expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId: owner } }]) {
		await a.db.prepare("DELETE FROM play_purchases WHERE token = 'again'").run();
		acknowledged = false;
		assert.equal(await buy(bob, 'cloud_premium', 'again'), 403);
		assert.equal(await buy(alice, 'cloud_premium', 'again'), 200);
		assert.equal(acknowledged, true);
	}
	await wait(4 * 86400); // Google no longer names the earlier owner
	assert.equal(await plan(), 'premium');
	await a.db.prepare("DELETE FROM play_purchases WHERE token = 'again'").run();

	assert.equal(await buy(alice, 'cloud_lifetime', 'life'), 200);
	missing = true;
	await wait(7 * 3600);
	assert.equal(await plan(), 'lifetime');
	assert.equal(await buy(alice, 'cloud_lifetime', 'new'), 503);
	await wait(4 * 86400);
	assert.equal(await plan(), 'free');
	missing = false;
	await wait(601);
	assert.equal(await plan(), 'lifetime');

	await a.db.prepare("UPDATE verify_attempts SET count = 60").run();
	asked = 0;
	assert.equal(await buy(alice, 'cloud_lifetime', 'life'), 429);
	assert.equal(asked, 0);
	await a.db.prepare("UPDATE verify_attempts SET since = since - 3601").run();
	assert.equal(await buy(alice, 'cloud_lifetime', 'life'), 200);
});

test('launch checkouts reserve the final slot atomically', async t => {
	const a = await app(t, true, origin, 'dist/index.js', () => { throw Error(); });
	const cookies = await Promise.all([a.login('alice'), a.login('bob')]);
	const ids = await Promise.all(cookies.map(async cookie => (await (await a.call('/api/session', cookie)).json()).account.id));
	await a.db.prepare(`WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<999)
		INSERT INTO users SELECT 'seed-'||n,'sub-'||n,'test' FROM ids`).run();
	await a.db.prepare("INSERT INTO launch_slots SELECT id,0,1 FROM users WHERE id LIKE 'seed-%'").run();
	const reserve = async i => (await (await a.call('/api/billing/reserve', cookies[i], { method: 'POST', headers: { 'X-Moodtracker-Account': ids[i] } })).json()).launch;
	const result = await Promise.all([reserve(0), reserve(1)]);
	assert.equal(result.filter(Boolean).length, 1);
	await a.db.prepare('UPDATE launch_slots SET reserved_until=0 WHERE purchased=0').run();
	assert.equal(await reserve(result.indexOf(false)), true);
});

test('a Google Play outage, earlier users and unused photos', async t => {
	let owner, down = false;
	const a = await app(t, true, origin, 'dist/index.js', () => down ? new Response(null, { status: 500 }) : Response.json({
		obfuscatedExternalAccountId: owner, purchaseStateContext: { purchaseState: 'PURCHASED' }, acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
		productLineItem: [{ productId: 'cloud_lifetime' }]
	}));
	const alice = await a.login('alice'), bob = await a.login('bob');
	const session = async cookie => (await a.call('/api/session', cookie)).json();
	const bobId = (await session(bob)).account.id;
	owner = (await session(alice)).account.id;
	assert.equal((await session(alice)).billing.plan, 'free');
	assert.equal((await a.call('/api/billing/verify', alice, { method: 'POST', headers: { 'X-Moodtracker-Account': owner }, body: JSON.stringify({ product: 'cloud_lifetime', token: 'one' }) })).status, 200);

	const hours = async n => a.db.prepare('UPDATE play_purchases SET checked = unixepoch() - ?1, tried = unixepoch() - ?1').bind(n * 3600).run();
	const day = '2026-12-18';
	const photos = () => a.db.prepare('SELECT id FROM photo_uploads WHERE user_id = ? ORDER BY id').bind(owner).all().then(({ results }) => results.map(({ id }) => id));
	const upload = (id) => a.call(`/api/photos/${id}`, alice, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([255, 216, 255, 1]) });
	for (const id of ['kept', 'removed', 'never']) assert.equal((await upload(id)).status, 204);
	assert.equal((await a.push(alice, 'one', day, 0, entry(day, '', ['kept', 'removed']))).status, 200);
	assert.equal((await a.push(alice, 'two', day, 1, entry(day, '', ['kept']))).status, 200);
	await upload('kept'); // sent again and not followed by a change: marked, but in use
	await upload('again');
	assert.deepEqual(await photos(), ['again', 'kept', 'never', 'removed']); // too early
	await a.db.prepare("UPDATE photo_unused SET since = 0").run();
	await upload('new');
	assert.deepEqual(await photos(), ['kept', 'new']);
	assert.equal((await a.call('/api/photos/kept', alice)).status, 200);
	assert.equal((await a.call('/api/photos/removed', alice)).status, 404);
	const again = await a.push(alice, 'one', day, 0, entry(day, '', ['kept', 'removed'])); // its answer got lost, and the photo is gone since
	assert.equal(again.status, 200);
	assert.equal((await again.json()).record.revision, 1);
	assert.equal((await (await a.push(alice, 'one', day, 0, entry(day, 'other', ['kept', 'removed']))).json()).error, 'operation_id_reused');
	assert.equal((await a.push(alice, 'three', day, 2, entry(day, '', ['kept', 'removed']))).status, 409); // and the device uploads it again
	assert.equal((await upload('removed')).status, 204);
	assert.equal((await a.push(alice, 'four', day, 2, entry(day, '', ['kept', 'removed']))).status, 200);

	// While a photo is being deleted, no day can start using it and no device can send it again.
	assert.equal((await upload('busy')).status, 204);
	const deleting = async (ago) => a.db.prepare("UPDATE photo_unused SET since = 0, deleting = unixepoch() - ? WHERE id = 'busy'").bind(ago).run();
	await deleting(0);
	const busy = () => a.push(alice, 'five', day, 3, entry(day, '', ['kept', 'busy']));
	assert.equal((await busy()).status, 409);
	assert.equal((await busy()).status, 409);
	assert.equal((await upload('busy')).status, 503);
	assert.equal((await a.call('/api/photos/busy', alice)).status, 200);
	await deleting(600); // that cleanup stopped halfway: the next one finishes it
	assert.equal((await upload('busy')).status, 204);
	assert.equal((await busy()).status, 200);
	assert.equal((await a.db.prepare('SELECT COUNT(*) n FROM photo_unused WHERE deleting > 0').first()).n, 0);
	// Space comes back without another upload.
	assert.equal((await a.push(alice, 'six', day, 4, entry(day, '', ['kept']))).status, 200);
	const { used } = (await session(alice)).billing;
	await a.db.prepare('UPDATE photo_unused SET since = 0').run();
	assert.ok((await session(alice)).billing.used < used);
	assert.deepEqual(await photos(), ['kept']);

	down = true;
	await hours(24);
	assert.equal((await session(alice)).billing.plan, 'lifetime'); // paid, and Google can't confirm it today
	await a.db.prepare("UPDATE play_purchases SET product = 'cloud_premium', expires = unixepoch() - 60").run();
	assert.equal((await session(alice)).billing.plan, 'premium'); // a yearly renewal during the outage
	assert.equal((await a.call('/api/changes', alice)).status, 200);
	await hours(24 * 4);
	assert.equal((await a.call('/api/changes', alice)).status, 503); // unknown, so not "you must pay"
	assert.equal((await session(alice)).billing.plan, 'unknown'); // and the app can say so
	assert.equal((await session(bob)).billing.plan, 'free');
	await a.db.prepare("INSERT INTO cloud_grants VALUES (?, 'lifetime')").bind(bobId).run();
	assert.equal((await session(bob)).billing.limit, 500000000);
	await a.db.prepare("UPDATE cloud_grants SET plan = 'premium'").run();
	assert.equal((await session(bob)).billing.plan, 'premium');
	assert.equal((await a.call('/api/changes', bob)).status, 200);
});

test('without billing the server works before the new tables exist, and the migration keeps synced days', async t => {
	const a = await app(t, true, origin, 'dist/index.js', undefined, false);
	const alice = await a.login('alice');
	const day = '2026-12-18';
	const upload = (id) => a.call(`/api/photos/${id}`, alice, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([255, 216, 255, 1]) });
	assert.equal((await upload('old')).status, 204);
	assert.equal((await a.push(alice, 'one', day, 0, entry(day, 'first', ['old']))).status, 200);
	assert.equal((await a.push(alice, 'two', day, 1, entry(day, 'second', ['old']))).status, 200);
	const before = await (await a.call('/api/changes', alice)).json();
	assert.equal((await (await a.call('/api/session', alice)).json()).billing, undefined);
	await a.migrate('0002_play.sql');
	assert.deepEqual(await (await a.call('/api/changes', alice)).json(), before);
	assert.equal((await a.push(alice, 'three', day, 2, entry(day, 'third', ['old']))).status, 200);
	const { results } = await a.db.prepare('SELECT revision, data FROM changes').all();
	assert.equal(results.length, 1);
	assert.equal(JSON.parse(results[0].data).note, 'third'); // the version before this one reads the data here
});

for (const paidSchema of [false, true]) test(`deleting an account removes everything of one person only, ${paidSchema ? 'with' : 'before'} paid sync`, async t => {
	const a = await app(t, true, origin, 'dist/index.js', undefined, paidSchema);
	const cookies = { alice: await a.login('alice'), bob: await a.login('bob') };
	const second = await a.login('alice'); // another device
	const day = '2026-12-18';
	const ids = {};
	for (const [who, cookie] of Object.entries(cookies)) {
		ids[who] = (await (await a.call('/api/session', cookie)).json()).account.id;
		assert.equal((await a.call('/api/photos/walk', cookie, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([255, 216, 255, 1]) })).status, 204);
		assert.equal((await a.push(cookie, 'one', day, 0, entry(day, who, ['walk']))).status, 200);
		if (paidSchema) {
			await a.db.prepare("INSERT INTO play_purchases(token, user_id, product, expires, checked, acknowledged) VALUES (?, ?, 'cloud_lifetime', 1, 1, 1)").bind(who, ids[who]).run();
			await a.db.prepare('INSERT INTO launch_slots VALUES (?, 0, 1)').bind(ids[who]).run();
			await a.db.prepare('INSERT INTO verify_attempts VALUES (?, 1, 1)').bind(ids[who]).run();
			await a.db.prepare("INSERT INTO cloud_grants VALUES (?, 'premium')").bind(ids[who]).run();
			await a.db.prepare("INSERT INTO photo_unused(user_id, id, since) VALUES (?, 'other', 1)").bind(ids[who]).run();
		}
	}
	const bucket = await a.mf.getR2Bucket('PHOTOS');
	await Promise.all(Array.from({ length: 1005 }, (_, i) => bucket.put(`${ids.alice}/many-${i}`, 'x'))); // more than one page
	const count = async (who) => {
		const { results } = await a.db.prepare("SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND c.name = 'user_id'").all();
		let rows = (await a.db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').bind(ids[who]).first('n'));
		for (const { name } of results) rows += await a.db.prepare(`SELECT COUNT(*) AS n FROM ${name} WHERE user_id = ?`).bind(ids[who]).first('n');
		return { tables: results.length, rows, photos: (await bucket.list({ prefix: `${ids[who]}/` })).objects.length };
	};
	const bob = await count('bob');
	assert.ok(bob.rows > bob.tables - 1); // every table has something to delete
	const remove = (cookie, headers) => a.call('/api/account/delete', cookie, { method: 'POST', headers });
	assert.equal((await remove(undefined, { 'X-Moodtracker-Account': ids.alice })).status, 401);
	assert.equal((await remove(cookies.alice)).status, 400);
	assert.equal((await remove(cookies.bob, { 'X-Moodtracker-Account': ids.alice })).status, 403);
	assert.equal((await remove(cookies.alice, { 'X-Moodtracker-Account': ids.alice, Origin: 'https://evil.example' })).status, 403);
	assert.ok((await count('alice')).rows > 1);

	const response = await remove(cookies.alice, { 'X-Moodtracker-Account': ids.alice });
	assert.equal(response.status, 204);
	assert.match(response.headers.get('Set-Cookie'), /moodtracker_session=;.*Max-Age=0/);
	assert.deepEqual(await count('alice'), { tables: bob.tables, rows: 0, photos: 0 });
	assert.deepEqual(await count('bob'), bob);
	assert.equal((await a.call('/api/changes', second)).status, 401);
	const again = (await (await a.call('/api/session', await a.login('alice'))).json()).account;
	assert.notEqual(again.id, ids.alice);
});

test('a photo that arrives just after its account was deleted does not stay behind', async t => {
	const a = await app(t);
	const cookie = await a.login('alice');
	const { id } = (await (await a.call('/api/session', cookie)).json()).account;
	const bucket = await a.mf.getR2Bucket('PHOTOS');
	const { default: worker } = await import('../dist/index.js');
	const env = { DB: a.db, APP_ORIGIN: origin, PHOTOS: {
		head: (key) => bucket.head(key), delete: (key) => bucket.delete(key),
		async put(...file) {
			assert.equal((await a.call('/api/account/delete', cookie, { method: 'POST', headers: { 'X-Moodtracker-Account': id } })).status, 204);
			return bucket.put(...file);
		}
	} };
	const response = await worker.fetch(new Request(`${origin}/api/photos/late`, { method: 'PUT', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'image/jpeg' }, body: new Uint8Array([255, 216, 255, 1]) }), env);
	assert.equal(response.status, 401);
	assert.deepEqual((await bucket.list()).objects, []);
});
