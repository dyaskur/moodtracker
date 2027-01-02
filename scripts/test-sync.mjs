// Node integration runner; browser imports below are resolved by the local Vite server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { chromium, webkit, expect } from '@playwright/test';

const { Miniflare } = createRequire(new URL('../cloud/package.json', import.meta.url))('miniflare');
const token = (id) => createHash('sha256').update(id).digest('hex');

test('two local devices sync through Workers, D1 and R2 without losing offline edits', { timeout: 180_000 }, async (t) => {
	let api;
	// Test-only bridge: the browser uses the real API, not mocked sync responses.
	const server = await createServer({ server: { port: 0 }, plugins: [{ name: 'sync-test-api', configureServer(server) {
		server.middlewares.use('/api', async (req, res, next) => {
			if (!api) return next();
			try {
				const chunks = [];
				for await (const chunk of req) chunks.push(chunk);
				const response = await api.dispatchFetch(`${origin}${req.originalUrl}`, { method: req.method, headers: req.headers,
					...(!['GET', 'HEAD'].includes(req.method) ? { body: Buffer.concat(chunks) } : {}), redirect: 'manual' });
				res.statusCode = response.status;
				for (const [key, value] of response.headers) res.setHeader(key, value);
				res.end(Buffer.from(await response.arrayBuffer()));
			} catch (error) { next(error); }
		});
	} }] });
	t.after(() => server.close());
	await server.listen();
	const origin = `http://localhost:${server.httpServer.address().port}`;
	api = new Miniflare({ workers: [{ config: { name: 'api', compatibilityDate: '2026-12-01',
		manifest: { mainModule: 'index.js', modules: { 'index.js': { type: 'esm', contents: await readFile('cloud/dist/index.js', 'utf8') } } },
		env: { DB: { type: 'd1', id: 'client-test' }, PHOTOS: { type: 'r2', name: 'client-photos' }, APP_ORIGIN: { type: 'json', value: origin } }
	} }] });
	t.after(() => api.dispose());
	const db = await api.getD1Database('DB');
	const migration = await readFile('cloud/migrations/0001_sync.sql', 'utf8');
	for (const sql of migration.match(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:TABLE|INDEX)[\s\S]*?;|PRAGMA[^;]*;/g)) await db.prepare(sql).run();
	// Seed authenticated sessions only in this disposable test database. Google flow has separate API tests.
	for (const id of ['alice', 'bob']) {
		await db.prepare('INSERT INTO users VALUES (?, ?, ?)').bind(id, id, `${id}@example.test`).run();
	}
	for (const id of ['alice-a', 'alice-b', 'bob']) await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(token(token(id)), id.startsWith('alice') ? 'alice' : 'bob', Math.floor(Date.now() / 1000) + 3600).run();
	const browser = process.env.SYNC_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
	t.after(() => browser.close());
	const device = async (id) => {
		// Offline/service-worker behavior has its own production-build suite. Here routes simulate API failures.
		const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
		if (id) await context.addCookies([{ name: 'moodtracker_session', value: token(id), url: origin }]);
		await context.addInitScript(() => {
			if (!localStorage.getItem('settings')) localStorage.setItem('settings', JSON.stringify({ welcomed: true, language: 'en', installDismissed: true }));
		});
		return { context, page: await context.newPage() };
	};
	const a = await device('alice-a');
	const b = await device('alice-b');
	const shot = async (page, name, locator = page.locator('.cloud')) => {
		if (process.env.SYNC_SHOTS) {
			await locator.evaluate((element) => element.scrollIntoView({ block: 'center' }));
			await locator.screenshot({ path: `${process.env.SYNC_SHOTS}/${name}.png` });
		}
	};
	const run = async (page, method, ...args) => {
		return page.evaluate(async ({ method, args }) => {
			const cloud = await import('/src/lib/sync.ts');
			// Match the UI: its controls stay disabled while an automatic sync is running. Waiting in here leaves no gap in which the sync at the start of the app can begin.
			for (const end = Date.now() + 10_000; cloud.sync.busy;) {
				if (Date.now() > end) throw new Error('An automatic sync does not finish');
				await new Promise((done) => setTimeout(done, 20));
			}
			await cloud[method](...args);
			if (cloud.sync.error) throw new Error(cloud.sync.error);
		}, { method, args });
	};
	const idle = async (page) => {
		await expect.poll(() => page.evaluate(async () => {
			const { sync } = await import('/src/lib/sync.ts');
			return { busy: sync.busy, pending: sync.pending, error: sync.error };
		}), { timeout: 20_000 }).toEqual({ busy: false, pending: 0, error: '' });
	};
	const note = (page) => page.getByRole('textbox', { name: "Today's note" });
	const connect = async (page) => {
		await page.goto(`${origin}/settings`);
		await page.locator('dialog[aria-label="Restoring"]').waitFor({ state: 'attached' });
		await page.evaluate(() => {
			window.restoreFlashes = 0;
			new MutationObserver((changes) => {
				for (const change of changes) if (change.oldValue === null) window.restoreFlashes++;
			}).observe(document.querySelector('dialog[aria-label="Restoring"]'), { attributes: true, attributeFilter: ['open'], attributeOldValue: true });
		});
		await page.getByRole('button', { name: 'Connect this journal', exact: true }).click();
		await expect(page.getByRole('dialog')).toContainText('alice@example.test');
		await expect(page.getByRole('dialog')).not.toContainText('Comparing');
		await shot(page, 'sync-confirm', page.getByRole('dialog', { name: 'Connect this journal' }));
		await page.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(page.getByRole('dialog', { name: 'Connect this journal' })).toBeHidden({ timeout: 20_000 });
		await idle(page);
		assert.equal(await page.evaluate(() => window.restoreFlashes), 0, 'connecting must not flash the backup-restore modal');
	};
	await a.page.goto(`${origin}/entry?date=2026-12-27`);
	await note(a.page).fill('A quiet morning before connecting');
	assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM records').first()).n, 0);
	await connect(a.page);
	await shot(a.page, 'sync-connected');
	await expect(a.page.getByRole('button', { name: 'Undo connecting' })).toBeHidden(); // the cloud was empty
	await connect(b.page);
	await expect(b.page.getByRole('button', { name: 'Undo connecting' })).toBeHidden(); // the device was empty
	await b.page.goto(`${origin}/entry?date=2026-12-27`);
	await expect(note(b.page)).toHaveValue('A quiet morning before connecting');

	await t.test('refreshes block editing and navigation without opening the restore modal', async () => {
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await note(a.page).waitFor();
		await idle(a.page);
		await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { changeEverything } = await import('/src/lib/store.svelte.ts');
			const read = db.entries.toArray.bind(db.entries);
			const rows = await read();
			db.entries.toArray = () => {
				db.entries.toArray = read;
				return new Promise((done) => { window.finishRefresh = () => done(rows); });
			};
			window.refreshDone = changeEverything(async () => {}, false).finally(() => { db.entries.toArray = read; });
		});
		try {
			await expect(note(a.page)).toBeDisabled();
			await expect(a.page.getByRole('button', { name: 'good', exact: true })).toBeDisabled();
			await expect(a.page.getByRole('button', { name: 'Delete this day', exact: true })).toBeDisabled();
			await expect(a.page.getByRole('button', { name: 'Done', exact: true })).toBeDisabled();
			await expect(a.page.getByRole('dialog', { name: 'Restoring' })).toBeHidden();
		} finally {
			await expect.poll(() => a.page.evaluate(() => typeof window.finishRefresh)).toBe('function');
			await a.page.evaluate(async () => { window.finishRefresh(); await window.refreshDone; });
		}
		await expect(note(a.page)).toBeEnabled();
		await note(a.page).fill('An edit after the refresh');
		await expect.poll(() => a.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27'))?.note)).toBe('An edit after the refresh');
		await note(a.page).fill('A quiet morning before connecting');
		await run(a.page, 'synchronize');
	});

	await t.test('failed mood saves and deletions keep their screens open for retry', async () => {
		const local = await device();
		await local.page.goto(`${origin}/?log`);
		await local.page.getByRole('button', { name: 'good', exact: true }).waitFor();
		await local.page.evaluate(() => {
			const put = IDBObjectStore.prototype.put;
			window.allowWrites = () => { IDBObjectStore.prototype.put = put; };
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'entries') throw new DOMException('Disk is full', 'QuotaExceededError');
				return put.apply(this, args);
			};
		});
		await local.page.getByRole('button', { name: 'good', exact: true }).click();
		await expect(local.page.locator('.banner')).toContainText("Your last change wasn't saved");
		await expect(local.page).toHaveURL(`${origin}/?log`);
		await local.page.evaluate(() => window.allowWrites());
		await local.page.getByRole('button', { name: 'good', exact: true }).click();
		await local.page.waitForURL('**/entry?date=*');
		const entryUrl = local.page.url();
		await local.page.getByRole('button', { name: 'Delete this day', exact: true }).click();
		await local.page.evaluate(() => {
			const remove = IDBObjectStore.prototype.delete;
			window.allowDeletion = () => { IDBObjectStore.prototype.delete = remove; };
			IDBObjectStore.prototype.delete = function (...args) {
				if (this.name === 'entries') throw new DOMException('Disk unavailable', 'UnknownError');
				return remove.apply(this, args);
			};
		});
		await local.page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect.poll(() => local.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).store.saveFailed)).toBe(true);
		await expect(local.page).toHaveURL(entryUrl);
		await expect(local.page.getByRole('dialog', { name: 'Delete this day?' })).toBeVisible();
		await local.page.evaluate(() => window.allowDeletion());
		await local.page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(local.page).not.toHaveURL(entryUrl);
		await local.context.close();
	});

	await t.test('a fresh device can sign in from welcome without starting a new journal', async () => {
		const fresh = await device('alice-a');
		await fresh.page.goto(`${origin}/settings`);
		await fresh.page.getByRole('button', { name: 'Connect this journal', exact: true }).waitFor();
		await fresh.page.evaluate(async () => { (await import('/src/lib/settings.svelte.ts')).settings.welcomed = false; });
		await fresh.page.goto(`${origin}/welcome`);
		await expect(fresh.page.getByRole('button', { name: 'Continue without an account' })).toBeVisible();
		await expect(fresh.page.getByRole('heading', { name: 'What would you like to keep an eye on?' })).toBeHidden();
		await shot(fresh.page, 'welcome-english', fresh.page.locator('main'));
		await fresh.page.locator('label[lang="id"]').click();
		await expect(fresh.page.getByRole('button', { name: 'Lanjut tanpa akun' })).toBeVisible();
		await shot(fresh.page, 'welcome-indonesia', fresh.page.locator('main'));
		await fresh.page.locator('label[lang="en"]').click();
		await fresh.page.setViewportSize({ width: 320, height: 740 });
		await fresh.page.emulateMedia({ colorScheme: 'dark' });
		await shot(fresh.page, 'welcome-dark-small', fresh.page.locator('main'));
		await fresh.page.getByRole('button', { name: 'Continue without an account' }).click();
		await expect(fresh.page.getByRole('heading', { name: 'What would you like to keep an eye on?' })).toBeVisible();
		await shot(fresh.page, 'welcome-conditions', fresh.page.locator('main'));
		await fresh.page.getByRole('button', { name: 'Back', exact: true }).click();
		// Google itself is tested separately; simulate its return to this fresh device's real session.
		await fresh.context.route('**/api/auth/google', (route) => route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/settings?sync=connected")</script>' }));
		await fresh.page.getByRole('link', { name: 'Continue with Google' }).click();
		await expect(fresh.page).toHaveURL(`${origin}/settings?sync=connected`);
		await fresh.page.getByRole('button', { name: 'Connect this journal', exact: true }).click();
		await fresh.page.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(fresh.page.getByRole('dialog', { name: 'Connect this journal' })).toBeHidden();
		await idle(fresh.page);
		await fresh.page.goto(`${origin}/entry?date=2026-12-27`);
		await expect(note(fresh.page)).toHaveValue('A quiet morning before connecting');
		await fresh.context.close();
	});

	await t.test('a device that already has a journal is combined with the one in the cloud', async () => {
		const old = await device('alice-a');
		await old.page.goto(`${origin}/entry?date=2026-12-27`);
		await note(old.page).fill('Written on the old phone');
		await expect.poll(() => old.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27'))?.note)).toBe('Written on the old phone');
		await old.page.evaluate(async () => {
			const { saveBlocks, saveEntry, savePlan, store } = await import('/src/lib/store.svelte.ts');
			const { settings, savePreferences } = await import('/src/lib/settings.svelte.ts');
			const { db } = await import('/src/lib/db.ts');
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
			await saveEntry('2026-12-27', (day) => { day.mood = 4; day.photos = ['old-photo']; }, { id: 'old-photo', save: () => db.photos.put({ id: 'old-photo', jpeg }) });
			await saveEntry('2026-12-20', (day) => { day.note = 'Only on the old phone'; });
			await savePlan('care', 'Call my sister');
			await saveBlocks(store.savedBlocks.map((block) => block.id === 'hobbies' ? { ...block, icons: [...block.icons, { id: 'old-icon', label: 'pottery', image: 'herb' }] } : block));
			settings.weekStart = 1; await savePreferences();
		});
		await connect(old.page); // waits until nothing is pending, so no conflict either
		const state = (page) => page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const day = await db.entries.get('2026-12-27');
			return { note: day.note, mood: day.mood, photos: day.photos, other: (await db.entries.get('2026-12-20')).note, plan: (await db.plan.get('care')).value,
				icon: (await db.blocks.get('hobbies')).icons.at(-1).id, week: (await db.preferences.get('preferences')).data.weekStart, bytes: (await db.photos.get('old-photo')).jpeg.byteLength > 100 };
		});
		const joined = { note: 'A quiet morning before connecting\n\nWritten on the old phone', mood: 4, photos: ['old-photo'], other: 'Only on the old phone', plan: 'Call my sister', icon: 'old-icon', week: 0, bytes: true };
		assert.deepEqual(await state(old.page), joined);
		await run(b.page, 'synchronize');
		assert.deepEqual(await state(b.page), joined);
		await run(a.page, 'synchronize'); // the tests below edit this day there
		// Changes since then, and a photo that only the kept copy still has.
		await old.page.evaluate(async () => {
			const { deleteEntry, saveEntry } = await import('/src/lib/store.svelte.ts');
			await saveEntry('2026-12-27', (day) => { day.photos = []; });
			await (await import('/src/lib/db.ts')).db.photos.delete('old-photo');
			await deleteEntry('2026-12-20');
		});
		await run(old.page, 'synchronize');
		await old.page.reload();
		await old.page.getByRole('button', { name: 'Undo connecting' }).click();
		await shot(old.page, 'sync-undo', old.page.getByRole('dialog', { name: 'Undo connecting?' }));
		const records = async () => (await db.prepare("SELECT kind, id, revision FROM records WHERE user_id = 'alice' ORDER BY kind, id").all()).results;
		const before = await records();
		await old.page.getByRole('button', { name: 'Put it back' }).click();
		await expect(old.page.getByText('This device is back as it was before you connected it.')).toBeVisible();
		const original = { note: 'Written on the old phone', mood: 4, photos: ['old-photo'], other: 'Only on the old phone', plan: 'Call my sister', icon: 'old-icon', week: 1, bytes: true };
		assert.deepEqual(await state(old.page), original);
		await old.page.reload();
		await old.page.getByRole('button', { name: 'Connect this journal', exact: true }).waitFor();
		assert.deepEqual(await state(old.page), original);
		assert.equal(await old.page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return (await import('/src/lib/settings.svelte.ts')).settings.weekStart * 10 + await db.cloud.count() + await db.outbox.count() + await db.before.count(); }), 10);
		assert.deepEqual(await records(), before);
		await run(a.page, 'synchronize');
		await old.context.close();
	});

	await t.test('an interrupted first upload keeps the undo until it is known that nothing was combined', async () => {
		await db.prepare("INSERT INTO users VALUES ('carol', 'carol', 'carol@example.test')").run();
		const open = async (text) => {
			await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(token(token(text)), 'carol', Math.floor(Date.now() / 1000) + 3600).run();
			const phone = await device(text);
			await phone.page.goto(`${origin}/settings`);
			await phone.page.evaluate(async (text) => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-10', (day) => { day.note = text; }), text);
			return phone;
		};
		const joined = (page) => page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return [!!(await db.cloud.get('account')).joined, await db.before.count()]; });
		const first = await open('first phone');
		const second = await open('second phone');
		await first.context.route('**/api/operations', (route) => route.abort());
		await run(first.page, 'connectCloud', 'carol').catch(() => {}); // the cloud was empty, but nothing was uploaded
		assert.deepEqual(await joined(first.page), [true, 1]);
		await run(second.page, 'connectCloud', 'carol');
		await idle(second.page);
		assert.deepEqual(await joined(second.page), [false, 0]);
		await first.context.unroute('**/api/operations');
		await run(first.page, 'synchronize');
		await idle(first.page);
		const read = () => first.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-10')).note);
		assert.equal(await read(), 'first phone\n\nsecond phone');
		assert.deepEqual(await joined(first.page), [true, 1]);
		await run(first.page, 'undoConnect');
		assert.equal(await read(), 'first phone');
		await first.context.close();
		await second.context.close();
	});

	await t.test('a first upload shows its progress, and leaves the app free to use meanwhile', async () => {
		await db.prepare("INSERT INTO users VALUES ('dora', 'dora', 'dora@example.test')").run();
		await db.prepare("INSERT INTO sessions VALUES (?, 'dora', ?)").bind(token(token('dora')), Math.floor(Date.now() / 1000) + 3600).run();
		const { page, context } = await device('dora');
		await page.goto(`${origin}/settings`);
		await page.getByRole('button', { name: 'Connect this journal', exact: true }).waitFor();
		await page.evaluate(async () => {
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			for (let day = 1; day <= 25; day++) await saveEntry(`2026-11-${String(day).padStart(2, '0')}`, (entry) => { entry.note = `Day ${day}`; });
			// Every time that the app is blocked, however short.
			window.blocked = 0;
			new MutationObserver((changes) => { window.blocked += changes.filter(({ target }) => target.disabled).length; }).observe(document.querySelector('fieldset.editing'), { attributes: true, attributeFilter: ['disabled'] });
		});
		let release;
		const held = new Promise((done) => { release = done; });
		let sent = 0;
		await context.route('**/api/operations', async (route) => { if (++sent === 12) await held; await route.continue(); });
		await page.getByRole('button', { name: 'Connect this journal', exact: true }).click();
		await page.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(page.locator('.cloud')).toContainText(/11 of \d+ changes sent/);
		await expect(page.getByRole('dialog', { name: 'Connect this journal' })).toBeHidden(); // it doesn't wait for the upload
		await expect(page.getByRole('button', { name: 'Syncing…' })).toHaveAttribute('aria-busy', 'true');
		await expect(page.getByRole('progressbar', { name: 'Syncing…' })).toHaveAttribute('aria-valuenow', '11');
		await shot(page, 'sync-progress');
		await page.getByRole('link', { name: 'Goals' }).click();
		await expect(page).toHaveURL(`${origin}/goals`);
		await page.goBack();
		release();
		await idle(page);
		await expect(page.locator('.cloud')).toContainText('Up to date');
		await expect(page.getByRole('button', { name: 'Sync now' })).toBeEnabled();
		assert.equal(await page.evaluate(() => window.blocked), 0, 'sending a day must not block the app');
		assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = 'dora' AND kind = 'entries'").first()).n, 25);
		// A day that is refused on the device isn't counted as sent.
		await context.unroute('**/api/operations');
		const again = new Promise((done) => { release = done; });
		await context.route('**/api/operations', async (route) => { await again; await route.continue(); });
		await page.evaluate(async () => {
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			await Promise.all([saveEntry('2026-10-01', (entry) => { entry.note = 'x'.repeat(2_000_000); }), saveEntry('2026-10-02', (entry) => { entry.note = 'Fits'; })]);
		});
		await expect(page.locator('.cloud')).toContainText('0 of 1 changes sent');
		release();
		await expect(page.locator('.cloud')).toContainText('too large to sync');
		await context.close();
	});
	await t.test('a day with too many photos can be combined after choosing which ones to keep', async () => {
		const date = '2026-12-15';
		const add = (page, ids, mood) => page.evaluate(async ({ date, ids, mood }) => {
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			const { db } = await import('/src/lib/db.ts');
			for (const [i, id] of ids.entries()) {
				const canvas = document.createElement('canvas'); canvas.width = canvas.height = 40;
				const pen = canvas.getContext('2d'); pen.fillStyle = `hsl(${(mood * 70 + i * 40) % 360} 70% 60%)`; pen.fillRect(0, 0, 40, 40);
				const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
				await saveEntry(date, (day) => { day.mood = mood; day.icons = ['walk']; day.note = `Note ${mood}`; day.photos = [...day.photos, id]; }, { id, save: () => db.photos.put({ id, jpeg }) });
			}
		}, { date, ids, mood });
		const kept = (page) => page.evaluate(async (date) => {
			const { db } = await import('/src/lib/db.ts');
			return { day: await db.entries.get(date), stored: (await db.photos.toCollection().primaryKeys()).filter((id) => /^[ab]-photo/.test(id)).sort() };
		}, date);
		await a.context.route('**/api/**', (route) => route.abort());
		await add(b.page, ['b-photo-1', 'b-photo-2'], 2);
		await run(b.page, 'synchronize');
		await add(a.page, ['a-photo-1', 'a-photo-2'], 4);
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
		await a.page.goto(`${origin}/settings`);
		const article = a.page.locator('.cloud article');
		await expect(article.locator('.versions img')).toHaveCount(4); // also the ones that were only in the cloud
		await expect(article.getByRole('button', { name: 'Combine both' })).toBeHidden();
		await shot(a.page, 'sync-photo-conflict', article);
		await article.getByRole('button', { name: 'Combine and choose photos' }).click();
		const sheet = a.page.getByRole('dialog', { name: 'Choose up to 3 photos' });
		await expect(sheet.getByRole('button', { name: 'Combine both' })).toBeDisabled();
		for (const n of [1, 2, 3]) await sheet.getByRole('button', { name: `Keep photo ${n}` }).click();
		await expect(sheet.getByRole('button', { name: 'Keep photo 4' })).toBeDisabled();
		await shot(a.page, 'sync-choose-photos', sheet);
		await sheet.getByRole('button', { name: 'Combine both' }).click();
		await expect(sheet).toBeHidden();
		await idle(a.page);
		await run(b.page, 'synchronize');
		for (const page of [a.page, b.page]) {
			const { day } = await kept(page);
			assert.deepEqual(day.photos.toSorted(), ['a-photo-1', 'a-photo-2', 'b-photo-1']);
			assert.equal(day.mood, 4);
			assert.equal(day.note, 'Note 2\n\nNote 4');
		}
		assert.deepEqual((await kept(a.page)).stored, ['a-photo-1', 'a-photo-2', 'b-photo-1']); // nothing left behind
	});

	await t.test('a medication added on two devices can be joined, also when the other one logs it meanwhile', async () => {
		const act = (page, body) => page.evaluate(body);
		for (const [page, id] of [[a.page, 'med-a'], [b.page, 'med-b']]) await page.evaluate(async (id) => {
			const { saveMeds, store } = await import('/src/lib/store.svelte.ts');
			await saveMeds([...store.meds, { id, name: 'Lithium', dose: id === 'med-a' ? '300 mg' : '300mg', perDay: 2, order: 0 }]);
		}, id);
		await run(a.page, 'synchronize'); await run(b.page, 'synchronize'); await run(a.page, 'synchronize');
		const log = (page, date) => page.evaluate(async (date) => {
			const { store } = await import('/src/lib/store.svelte.ts');
			await (await import('/src/lib/meds.ts')).markDose(date, store.meds.find(({ id }) => id === 'med-b'), 0, 't');
		}, date);
		await log(b.page, '2026-12-10');
		await run(b.page, 'synchronize');
		await run(a.page, 'synchronize');
		await b.context.route('**/api/**', (route) => route.abort());
		await log(b.page, '2026-12-11'); // before it hears that they were joined
		await a.page.goto(`${origin}/medications`);
		await expect(a.page.getByRole('heading', { name: 'Are these the same?' })).toBeVisible();
		await shot(a.page, 'meds-same', a.page.locator('main'));
		await a.page.getByRole('button', { name: 'Join them' }).click();
		const sheet = a.page.getByRole('dialog', { name: 'Join these medications?' });
		await shot(a.page, 'meds-join', sheet);
		await sheet.getByRole('button', { name: 'Join them' }).click();
		await expect(sheet).toBeHidden();
		await expect(a.page.getByRole('heading', { name: 'Are these the same?' })).toBeHidden();
		await run(a.page, 'synchronize');
		await b.context.unroute('**/api/**');
		await run(b.page, 'synchronize'); await idle(b.page);
		await run(a.page, 'synchronize');
		for (const page of [a.page, b.page]) assert.deepEqual(await act(page, async () => {
			const { db } = await import('/src/lib/db.ts');
			return { meds: (await db.meds.toArray()).map(({ id }) => id), taken: (await db.entries.bulkGet(['2026-12-10', '2026-12-11'])).map(({ meds }) => [Object.keys(meds), meds['med-a']?.taken]) };
		}), { meds: ['med-a'], taken: [[['med-a'], 1], [['med-a'], 1]] });
		for (const page of [a.page, b.page]) await page.goto(`${origin}/entry?date=2026-12-27`);
	});

	await t.test('first connection refuses a session different from the confirmed account', async () => {
		const first = await device('alice-a');
		await first.page.goto(`${origin}/settings`);
		await first.page.getByRole('button', { name: 'Connect this journal', exact: true }).click();
		await expect(first.page.getByRole('dialog')).toContainText('alice@example.test');
		await first.context.addCookies([{ name: 'moodtracker_session', value: token('bob'), url: origin }]);
		await first.page.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(first.page.getByRole('dialog')).toContainText('The signed-in account changed');
		assert.equal(await first.page.evaluate(async () => (await import('/src/lib/db.ts')).db.cloud.count()), 0);
		assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = 'bob'").first()).n, 0);
		await first.context.close();
	});

	await t.test('offline queue survives restart, and photos and safety plan reach the other device', async () => {
		await a.context.route('**/api/**', (route) => route.abort());
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await note(a.page).fill('Offline walk by the river');
		await a.page.evaluate(async () => {
			const { saveEntry, savePlan } = await import('/src/lib/store.svelte.ts');
			const { db } = await import('/src/lib/db.ts');
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
			await saveEntry('2026-12-27', (entry) => { entry.photos = ['walk-photo']; }, { id: 'walk-photo', save: () => db.photos.put({ id: 'walk-photo', jpeg }) });
			await savePlan('grounding', 'Name five things I can see');
		});
		await a.page.reload();
		await expect(note(a.page)).toHaveValue('Offline walk by the river');
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		await expect(note(b.page)).toHaveValue('Offline walk by the river');
		const received = await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			return { photo: (await db.photos.get('walk-photo')).jpeg.byteLength, plan: (await db.plan.get('grounding')).value };
		});
		assert.ok(received.photo > 100);
		assert.equal(received.plan, 'Name five things I can see');
	});

	await t.test('concurrent notes stay visible until an explicit conflict choice', async () => {
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('My offline version with important text');
		await note(b.page).fill('Other device version after therapy');
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
		await a.page.goto(`${origin}/settings`);
		await expect(a.page.getByRole('heading', { name: 'Choose which version to keep' })).toBeVisible();
		await expect(a.page.getByRole('heading', { name: 'Sunday, December 27, 2026' })).toBeVisible();
		await expect(a.page.locator('.preview').first()).toContainText('My offline version with important text');
		await expect(a.page.locator('.preview').last()).toContainText('Other device version after therapy');
		await shot(a.page, 'sync-conflict', a.page.locator('.cloud article'));
		await a.page.getByRole('button', { name: 'Keep this device' }).click();
		await idle(a.page);
		await run(b.page, 'synchronize');
		await expect(note(b.page)).toHaveValue('My offline version with important text');
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('Another offline version');
		await note(b.page).fill('Cloud version I want to keep');
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
		await a.page.goto(`${origin}/settings`);
		await a.page.getByRole('button', { name: 'Keep cloud version' }).click();
		await idle(a.page);
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await expect(note(a.page)).toHaveValue('Cloud version I want to keep');
	});

	await t.test('conflicts can be combined, one by one or all at once', async () => {
		const clash = async (dates) => {
			await run(b.page, 'synchronize');
			await run(a.page, 'synchronize');
			await a.context.route('**/api/**', (route) => route.abort());
			for (const [page, text] of [[a.page, 'from A'], [b.page, 'from B']]) await page.evaluate(async ({ dates, text }) => {
				const { saveEntry, savePlan } = await import('/src/lib/store.svelte.ts');
				for (const date of dates) await saveEntry(date, (day) => { day.note = `${date} ${text}`; });
				if (dates.length > 1) await savePlan('warning', `Signs ${text}`);
			}, { dates, text });
			await run(b.page, 'synchronize');
			await a.context.unroute('**/api/**');
			await run(a.page, 'synchronize');
			await a.page.goto(`${origin}/settings`);
		};
		const notes = (page, dates) => page.evaluate(async (dates) => (await (await import('/src/lib/db.ts')).db.entries.bulkGet(dates)).map((day) => day.note), dates);
		const dates = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
		for (const date of dates) await b.page.evaluate(async (date) => (await import('/src/lib/store.svelte.ts')).saveEntry(date, (day) => { day.note = 'Shared'; }), date);
		await b.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).savePlan('warning', 'Shared'));
		await clash(dates);
		await shot(a.page, 'sync-combine');
		await a.page.getByRole('button', { name: 'Combine all' }).click();
		await idle(a.page);
		await expect(a.page.locator('.cloud [role="alert"]')).toBeHidden(); // it was saved, so nothing may say that it failed
		await run(b.page, 'synchronize');
		const all = dates.map((date) => `${date} from A\n\n${date} from B`);
		assert.deepEqual(await notes(a.page, dates), all);
		assert.deepEqual(await notes(b.page, dates), all);
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.plan.get('warning')).value), 'Signs from B\n\nSigns from A');
		await clash(dates.slice(0, 1));
		await expect(a.page.getByRole('button', { name: 'Combine all' })).toBeHidden();
		await a.page.getByRole('button', { name: 'Combine both' }).click();
		await idle(a.page);
		assert.deepEqual(await notes(a.page, dates), all);
		for (const page of [a.page, b.page]) await page.goto(`${origin}/entry?date=2026-12-27`);
	});

	await t.test('lost acknowledgements retry the same operation, preserving later edits', async () => {
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await a.context.route('**/api/operations', async (route) => { await route.fetch(); await route.abort(); });
		await note(a.page).fill('Committed but response lost');
		await run(a.page, 'synchronize').catch(() => {});
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('New edit after the lost response');
		// A reload within milliseconds of typing can overtake the save on a slow machine.
		await expect.poll(() => a.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27'))?.note)).toBe('New edit after the lost response');
		await a.page.reload();
		await expect(note(a.page)).toHaveValue('New edit after the lost response');
		await a.context.unroute('**/api/**');
		await a.context.unroute('**/api/operations');
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		await expect(note(b.page)).toHaveValue('New edit after the lost response');
	});

	await t.test('an old acknowledgement cannot replace a newer cloud version', async () => {
		await a.context.route('**/api/operations', async (route) => { await route.fetch(); await route.abort(); });
		await note(a.page).fill('Saved before the other device');
		await run(a.page, 'synchronize').catch(() => {});
		await run(b.page, 'synchronize');
		await note(b.page).fill('Newer version from the other device');
		await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
			await (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-27', (day) => { day.photos = ['newer-photo']; }, { id: 'newer-photo', save: () => db.photos.put({ id: 'newer-photo', jpeg }) });
		});
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/operations');
		await run(a.page, 'synchronize');
		await idle(a.page);
		await expect(note(a.page)).toHaveValue('Newer version from the other device');
		assert.ok(await a.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.photos.get('newer-photo'))?.jpeg.byteLength > 100));
	});

	await t.test('custom configuration and preferences survive a second-device restart', async () => {
		await a.page.evaluate(async () => {
			const { saveBlocks, saveMeds, saveGoals, store } = await import('/src/lib/store.svelte.ts');
			const { settings, savePreferences } = await import('/src/lib/settings.svelte.ts');
			await saveBlocks([...store.savedBlocks, { id: 'custom', name: 'My routine', kind: 'icons', order: 99, icons: [{ id: 'custom.tea', label: 'Tea outside', image: 'herb' }] }]);
			await saveMeds([{ id: 'test-med', name: 'Example medication', dose: 'As prescribed', perDay: 2, order: 0 }]);
			await saveGoals([{ id: 'custom.tea', times: 3, period: 'week', order: 0 }]);
			settings.theme = 'dark'; settings.weekStart = 1; settings.noteFont = 'serif';
			await savePreferences();
		});
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		await b.page.reload();
		await expect(b.page.locator('html')).toHaveAttribute('data-theme', 'dark');
		const received = await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { settings } = await import('/src/lib/settings.svelte.ts');
			return { block: (await db.blocks.get('custom')).name, med: (await db.meds.get('test-med')).perDay,
				goal: (await db.goals.get('custom.tea')).times, week: settings.weekStart, font: settings.noteFont, pin: settings.pin };
		});
		assert.deepEqual(received, { block: 'My routine', med: 2, goal: 3, week: 1, font: 'serif', pin: '' });
	});

	await t.test('a failed outbox write cannot commit an untracked day', async () => {
		await a.context.route('**/api/**', (route) => route.abort());
		const result = await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			const previous = (await db.entries.get('2026-12-27')).note;
			const put = IDBObjectStore.prototype.put;
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'outbox') throw new DOMException('Disk is full', 'QuotaExceededError');
				return put.apply(this, args);
			};
			let saved;
			try { saved = await saveEntry('2026-12-27', (entry) => { entry.note = 'Text waiting for disk space'; }); }
			finally { IDBObjectStore.prototype.put = put; }
			const after = (await db.entries.get('2026-12-27')).note;
			await saveEntry('2026-12-27', (entry) => { entry.note = 'Recovered after disk space is available'; });
			return { saved, unchanged: after === previous };
		});
		assert.deepEqual(result, { saved: false, unchanged: true });
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		await expect(note(b.page)).toHaveValue('Recovered after disk space is available');
	});

	await t.test('a replayed conflict keeps the newest cloud revision and refuses stale choices', async () => {
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('Local draft for conflict replay');
		await note(b.page).fill('Cloud conflict version one');
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/**');
		await a.context.route('**/api/operations', async (route) => { await route.fetch(); await route.abort(); });
		await run(a.page, 'synchronize').catch(() => {});
		await note(b.page).fill('Cloud conflict version two');
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/operations');
		await run(a.page, 'synchronize');
		const stale = await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			return (await db.outbox.toArray()).find((item) => item.conflict);
		});
		assert.equal(stale.conflict.data.note, 'Cloud conflict version two');
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('New local text after reviewing the conflict');
		await assert.rejects(run(a.page, 'resolveCloud', stale, 'cloud'), /conflict_changed/);
		await expect(note(a.page)).toHaveValue('New local text after reviewing the conflict');
		await a.context.unroute('**/api/**');
		await a.page.goto(`${origin}/settings`);
		await a.page.getByRole('button', { name: 'Keep cloud version' }).click();
		await idle(a.page);
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await expect(note(a.page)).toHaveValue('Cloud conflict version two');
	});

	await t.test('oversized records stay local without blocking other changes and recover after editing', async () => {
		await a.page.evaluate(async () => {
			const { saveEntry, savePlan } = await import('/src/lib/store.svelte.ts');
			await saveEntry('2026-12-25', (day) => { day.note = '界'.repeat(100_000); });
			await savePlan('grounding', 'A separate change must still sync');
		});
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.plan.get('grounding')).value), 'A separate change must still sync');
		await a.page.goto(`${origin}/settings`);
		await expect(a.page.getByRole('alert')).toContainText('too large to sync');
		await shot(a.page, 'sync-too-large');
		await a.page.reload();
		await expect(a.page.getByRole('alert')).toContainText('too large to sync');
		await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			if ((await db.entries.get('2026-12-25')).note.length !== 100_000) throw new Error('Local note was truncated');
			await (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-25', (day) => { day.note = 'Shortened after the warning'; });
		});
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-25')).note), 'Shortened after the warning');
		await a.context.route('**/api/operations', (route) => route.fulfill({ status: 413, contentType: 'application/json', body: '{"error":"body_too_large"}' }));
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-25', (day) => { day.note = 'Server refuses this request'; }));
		await run(a.page, 'synchronize');
		await expect(a.page.getByRole('alert')).toContainText('too large to sync');
		await a.context.unroute('**/api/operations');
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-25', (day) => { day.note = 'Repaired after a definitive HTTP refusal'; }));
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-25')).note), 'Repaired after a definitive HTTP refusal');
	});

	await t.test('unsupported local records do not block other changes and recover after editing', async () => {
		await a.page.evaluate(async () => {
			const { saveEntry, savePlan } = await import('/src/lib/store.svelte.ts');
			await saveEntry('2026-12-25', (day) => { day.tags = ['duplicate', 'duplicate']; });
			await savePlan('grounding', 'Sync beyond an unsupported record');
		});
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.plan.get('grounding')).value), 'Sync beyond an unsupported record');
		await expect(a.page.getByRole('alert')).toContainText('not supported by cloud sync');
		await shot(a.page, 'sync-unsupported');
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-25', (day) => { day.tags = ['repaired']; }));
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		assert.deepEqual(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-25')).tags), ['repaired']);
	});

	await t.test('invalid photo uploads and unsupported IDs can be removed without blocking the queue', async () => {
		for (const refusal of ['signature', 'size', 'server']) {
			if (refusal === 'server') await a.context.route('**/api/photos/refused-server', (route) => route.fulfill({ status: 415, contentType: 'application/json', body: '{"error":"jpeg_required"}' }));
			await a.page.evaluate(async (refusal) => {
				const { db } = await import('/src/lib/db.ts');
				const { saveEntry, savePlan } = await import('/src/lib/store.svelte.ts');
				const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
				const jpeg = refusal === 'signature' ? new Uint8Array([1, 2, 3]).buffer : refusal === 'size' ? new ArrayBuffer(5 * 1024 * 1024 + 1) : await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
				await saveEntry('2026-12-26', (day) => { day.photos = [`refused-${refusal}`]; }, { id: `refused-${refusal}`, save: () => db.photos.put({ id: `refused-${refusal}`, jpeg }) });
				await savePlan('grounding', `Independent of ${refusal} photo refusal`);
			}, refusal);
			await run(a.page, 'synchronize');
			await run(b.page, 'synchronize');
			assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.plan.get('grounding')).value), `Independent of ${refusal} photo refusal`);
			await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).deleteEntry('2026-12-26'));
			await a.context.unroute('**/api/photos/refused-server');
			await run(a.page, 'synchronize');
			await idle(a.page);
		}
		for (const state of ['fresh', 'pending', 'rejected']) {
			await a.page.evaluate(async () => {
				const { saveMeds, store } = await import('/src/lib/store.svelte.ts');
				await saveMeds([...store.meds, { id: 'legacy.med', name: 'Imported legacy ID', dose: '', perDay: 1, order: 99 }]);
			});
			if (state === 'rejected') await run(a.page, 'synchronize');
			if (state === 'fresh') await a.page.evaluate(async () => (await import('/src/lib/db.ts')).db.outbox.filter((item) => item.id === 'legacy.med').delete());
			await a.page.evaluate(async () => {
				const { saveMeds, store } = await import('/src/lib/store.svelte.ts');
				await saveMeds(store.meds.filter((med) => med.id !== 'legacy.med'));
			});
			await run(a.page, 'synchronize');
			await idle(a.page);
		}
	});

	await t.test('backup photo replacements cannot change archived pending bytes', async () => {
		await b.context.route('**/api/**', (route) => route.abort());
		await a.page.evaluate(async () => {
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			for (const date of ['2026-12-23', '2026-12-24']) await saveEntry(date, (day) => { day.photos = ['walk-photo']; });
		});
		await run(a.page, 'synchronize');
		await b.page.evaluate(async () => (await import('/src/lib/db.ts')).db.photos.delete('walk-photo'));
		let downloads = 0;
		await b.context.unroute('**/api/**');
		await b.context.route('**/api/photos/walk-photo', (route) => { downloads++; return route.continue(); });
		await run(b.page, 'synchronize');
		assert.equal(downloads, 1); // shared across two current entry records in the same page
		await b.context.unroute('**/api/photos/walk-photo');
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-23', (day) => { day.note = 'Reuse the cached photo without rewriting it'; }));
		await run(a.page, 'synchronize');
		await b.page.evaluate(async () => {
			const { synchronize, sync } = await import('/src/lib/sync.ts');
			const put = IDBObjectStore.prototype.put;
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'photos') throw new DOMException('No space for another photo write', 'QuotaExceededError');
				return put.apply(this, args);
			};
			try { await synchronize(); if (sync.error) throw new Error(sync.error); }
			finally { IDBObjectStore.prototype.put = put; }
		});
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-23')).note), 'Reuse the cached photo without rewriting it');
		await a.context.route('**/api/operations', (route) => route.abort());
		await a.page.evaluate(async () => {
			await (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-27', (day) => { day.note = 'Upload original photo before restore'; day.photos = ['walk-photo']; });
		});
		await run(a.page, 'synchronize').catch(() => {});
		const result = await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { makeBackup, readBackup, restore } = await import('/src/lib/backup.ts');
			const { settings } = await import('/src/lib/settings.svelte.ts');
			const backup = await readBackup(await makeBackup(settings));
			const original = [...new Uint8Array((await db.photos.get('walk-photo')).jpeg)];
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			canvas.getContext('2d').fillStyle = 'red'; canvas.getContext('2d').fillRect(0, 0, 4, 4);
			const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
			backup.photos.set('walk-photo', jpeg);
			await restore(backup, 'replace');
			const day = await db.entries.get('2026-12-27');
			const archive = (await db.cloudPhotos.toArray()).find((item) => JSON.parse(item.key)[2] === 'walk-photo');
			return { renamed: day.photos[0] !== 'walk-photo', archived: [...new Uint8Array(archive.jpeg)], original };
		});
		assert.equal(result.renamed, true);
		assert.deepEqual(result.archived, result.original);
		await a.context.unroute('**/api/operations');
		await run(a.page, 'synchronize');
		await idle(a.page);
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const day = await db.entries.get('2026-12-27');
			return day.photos[0] !== 'walk-photo' && !!await db.photos.get(day.photos[0]);
		}), true);
		// A new device cannot know whether an imported ID already exists remotely.
		const fresh = await device('alice-a');
		await fresh.page.goto(`${origin}/backup`);
		await expect(fresh.page.getByRole('button', { name: 'Make a backup' })).toBeVisible();
		const imported = await fresh.page.evaluate(async () => {
			const { makeBackup, readBackup, restore } = await import('/src/lib/backup.ts');
			const { settings } = await import('/src/lib/settings.svelte.ts');
			const { db } = await import('/src/lib/db.ts');
			const backup = await readBackup(await makeBackup(settings));
			const jpeg = await (await fetch(document.createElement('canvas').toDataURL('image/jpeg'))).arrayBuffer();
			backup.photos = new Map([['walk-photo', jpeg], ['legacy photo/id', jpeg]]);
			backup.entries = [{ date: '2026-12-22', scales: {}, icons: [], note: 'Imported on a new device', photos: [...backup.photos.keys()], updatedAt: 1 }];
			await restore(backup, 'replace');
			return (await db.entries.get('2026-12-22')).photos;
		});
		assert.equal(imported.length, 2);
		assert.ok(imported.every((id) => /^[a-zA-Z0-9_-]{1,100}$/.test(id) && id !== 'walk-photo'));
		await fresh.context.close();
	});

	await t.test('cloud preferences survive a failed screen refresh and same-window retry', async () => {
		await idle(a.page);
		await b.page.evaluate(async () => {
			const { settings, savePreferences } = await import('/src/lib/settings.svelte.ts');
			settings.noteFont = 'sans';
			await savePreferences();
			await (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-27', (day) => { day.note = 'Downloaded note survives screen failure'; });
		});
		await run(b.page, 'synchronize');
		const result = await a.page.evaluate(async () => {
			const { synchronize, sync } = await import('/src/lib/sync.ts');
			const { settings } = await import('/src/lib/settings.svelte.ts');
			const getAll = IDBObjectStore.prototype.getAll;
			IDBObjectStore.prototype.getAll = function (...args) {
				if (this.name === 'entries') throw new DOMException('Screen refresh failed', 'UnknownError');
				return getAll.apply(this, args);
			};
			let error;
			try { await synchronize(); error = sync.error; }
			finally { IDBObjectStore.prototype.getAll = getAll; }
			const blocked = await (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-27', (day) => { day.mood = 1; });
			return { error, font: settings.noteFont, blocked };
		});
		assert.deepEqual(result, { error: 'reload_required', font: 'sans', blocked: false });
		await expect(a.page.locator('.banner')).toContainText('Reload before editing');
		await shot(a.page, 'sync-refresh-required', a.page.locator('.banner'));
		await run(a.page, 'synchronize');
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-27', (day) => { day.mood = 2; }));
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await import('/src/lib/settings.svelte.ts')).settings.noteFont), 'sans');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27')).note), 'Downloaded note survives screen failure');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27')).mood), 2);
	});

	await t.test('a local preference edit preserves unrelated cloud fields committed before adoption', async () => {
		await idle(a.page);
		const result = await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { putRecord, keyOf } = await import('/src/lib/sync-db.ts');
			const { settings, savePreferences } = await import('/src/lib/settings.svelte.ts');
			const account = await db.cloud.get('account');
			const key = keyOf(account.accountId, 'settings', 'preferences');
			const current = await db.cloudRecords.get(key);
			// Model the pull transaction committed by another window, before localStorage adoption.
			await db.transaction('rw', db.tables, () => putRecord({ ...current, data: { ...current.data, noteFont: 'serif' } }));
			settings.sleepTimes = true;
			await savePreferences();
			return { stored: (await db.preferences.get('preferences')).data.noteFont, shown: settings.noteFont, edited: settings.sleepTimes };
		});
		assert.deepEqual(result, { stored: 'serif', shown: 'serif', edited: true });
		const rapid = await a.page.evaluate(async () => {
			const { settings, savePreferences } = await import('/src/lib/settings.svelte.ts');
			const original = settings.theme;
			settings.theme = original === 'dark' ? 'light' : 'dark';
			const first = savePreferences();
			settings.theme = original;
			await Promise.all([first, savePreferences()]);
			return { original, shown: settings.theme, stored: (await (await import('/src/lib/db.ts')).db.preferences.get('preferences')).data.theme };
		});
		assert.equal(rapid.shown, rapid.original);
		assert.equal(rapid.stored, rapid.original);
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await import('/src/lib/settings.svelte.ts')).settings.noteFont), 'serif');
		assert.equal(await b.page.evaluate(async () => (await import('/src/lib/settings.svelte.ts')).settings.sleepTimes), true);
	});

	await t.test('replace backup forces its preferences over an unadopted disk change', async () => {
		await a.page.goto(`${origin}/backup`);
		await expect(a.page.getByRole('button', { name: 'Make a backup' })).toBeVisible();
		const file = await a.page.evaluate(async () => (await (await import('/src/lib/backup.ts')).makeBackup((await import('/src/lib/settings.svelte.ts')).settings)).text());
		const wanted = JSON.parse(file).settings.theme;
		await a.page.locator('input[type=file]').setInputFiles({ name: 'preferences.json', mimeType: 'application/json', buffer: Buffer.from(file) });
		await a.page.getByRole('button', { name: 'Replace everything', exact: true }).click();
		await a.page.waitForTimeout(600);
		const unrelated = await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const current = await db.preferences.get('preferences');
			const keep = { noteFont: current.data.noteFont === 'sans' ? 'serif' : 'sans', sleepTimes: !current.data.sleepTimes };
			await db.preferences.put({ ...current, data: { ...current.data, ...keep, theme: current.data.theme === 'dark' ? 'light' : 'dark' } });
			return keep;
		});
		await a.page.getByRole('button', { name: 'Replace everything', exact: true }).click();
		await expect(a.page.getByRole('alert').filter({ hasText: 'restored.' })).toBeVisible();
		await expect(a.page.locator('html')).toHaveAttribute('data-theme', wanted);
		assert.equal(await a.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.preferences.get('preferences')).data.theme), wanted);
		assert.deepEqual(await a.page.evaluate(async () => {
			const { noteFont, sleepTimes } = (await (await import('/src/lib/db.ts')).db.preferences.get('preferences')).data;
			return { noteFont, sleepTimes };
		}), unrelated);
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
	});

	await t.test('new local preferences invalidate an older cloud recovery marker', async () => {
		await a.context.route('**/api/**', (route) => route.abort());
		await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { settings, savePreferences, applyCloudPreferences } = await import('/src/lib/settings.svelte.ts');
			const older = (await db.preferences.get('preferences')).data;
			await db.meta.put({ id: 'cloud-preferences', value: JSON.stringify({ ...older, theme: 'light' }) });
			settings.theme = 'dark'; settings.noteFont = 'sans';
			await savePreferences();
			await applyCloudPreferences();
		});
		await a.page.reload();
		await expect(a.page.locator('html')).toHaveAttribute('data-theme', 'dark');
		assert.equal(await a.page.evaluate(async () => (await import('/src/lib/settings.svelte.ts')).settings.noteFont), 'sans');
		await a.context.unroute('**/api/**');
		await run(a.page, 'synchronize');
	});

	await t.test('cloud deletions cancel old photo work and unchanged entries recover missing cached photos', async () => {
		await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			const jpeg = await (await fetch(canvas.toDataURL('image/jpeg'))).arrayBuffer();
			await saveEntry('2026-12-19', (day) => { day.note = 'Original day'; day.photos = ['shared-photo']; }, { id: 'shared-photo', save: () => db.photos.put({ id: 'shared-photo', jpeg }) });
			await saveEntry('2026-12-20', (day) => { day.note = 'Surviving day'; day.photos = ['shared-photo']; });
		});
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		const picked = await b.page.evaluate(() => performance.now());
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).deleteEntry('2026-12-19'));
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		for (const recreate of [false, true]) {
			if (recreate) {
				await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-19', (day) => { day.note = 'Replacement day'; }));
				await run(a.page, 'synchronize');
				await run(b.page, 'synchronize');
			}
			const day = await b.page.evaluate(async (picked) => {
				const { addPhoto } = await import('/src/lib/photos.ts');
				await addPhoto('2026-12-19', new ArrayBuffer(8), picked);
				return (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-19')) ?? null;
			}, picked);
			assert.deepEqual(day?.photos ?? [], []);
			assert.equal(day?.note ?? null, recreate ? 'Replacement day' : null);
		}
		await b.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).deleteEntry('2026-12-19'));
		await b.page.evaluate(async () => (await import('/src/lib/db.ts')).db.photos.delete('shared-photo'));
		await run(b.page, 'synchronize');
		assert.ok(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.photos.get('shared-photo'))?.jpeg.byteLength > 100));
		await b.page.evaluate(async () => (await import('/src/lib/photos.ts')).removePhoto('2026-12-20', 'shared-photo'));
		assert.equal(await b.page.evaluate(async () => !!await (await import('/src/lib/db.ts')).db.photos.get('shared-photo')), false);
		await run(b.page, 'synchronize');
		await run(a.page, 'synchronize');
	});

	await t.test('routine sync does not invalidate a plan draft in a window awaiting refresh', async () => {
		const stale = await b.context.newPage();
		await stale.addInitScript(() => {
			const descriptor = Object.getOwnPropertyDescriptor(BroadcastChannel.prototype, 'onmessage');
			Object.defineProperty(BroadcastChannel.prototype, 'onmessage', { ...descriptor, set(value) { if (this.name !== 'moodtracker') descriptor.set.call(this, value); } });
		});
		await stale.goto(`${origin}/support`);
		await expect(stale.getByRole('textbox', { name: 'What helps me feel grounded' })).toBeVisible();
		await a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).saveEntry('2026-12-19', (day) => { day.note = 'Unrelated cloud edit'; }));
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await stale.evaluate(async () => (await import('/src/lib/store.svelte.ts')).savePlan('contacts', 'Draft from another window')), true);
		await stale.close();
		await run(b.page, 'synchronize');
		await run(a.page, 'synchronize');
		assert.equal(await a.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.plan.get('contacts')).value), 'Draft from another window');
	});

	await t.test('a photo prepared before a restore explains why it must be selected again', async () => {
		const local = await device();
		await local.page.goto(`${origin}/entry?date=2026-12-14`);
		await local.page.getByRole('button', { name: "Today's photos", exact: true }).click();
		const png = await local.page.evaluate(() => {
			const original = window.createImageBitmap.bind(window);
			window.createImageBitmap = (...args) => new Promise((resolve, reject) => {
				window.releasePhoto = () => original(...args).then(resolve, reject);
			});
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			return canvas.toDataURL('image/png').split(',')[1];
		});
		await local.page.getByLabel('Add photos', { exact: true }).setInputFiles({ name: 'before-restore.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
		await expect.poll(() => local.page.evaluate(() => typeof window.releasePhoto)).toBe('function');
		await local.page.evaluate(async () => {
			await (await import('/src/lib/store.svelte.ts')).changeEverything(async () => {});
			await window.releasePhoto();
		});
		const warning = local.page.getByRole('status').filter({ hasText: 'The journal is changing or needs reloading' });
		await expect(warning).toContainText('choose the photo again');
		assert.equal(await local.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-14'))?.photos.length ?? 0), 0);
		await shot(local.page, 'photo-restore-retry', warning.locator('..'));
		await local.context.close();
	});

	await t.test('refresh recovery keeps failed drafts and its button saves before replacing memory', async () => {
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await expect(note(a.page)).toBeVisible();
		await idle(a.page);
		await a.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			const { load, saveEntry } = await import('/src/lib/store.svelte.ts');
			const read = db.entries.toArray;
			let reject;
			db.entries.toArray = () => new Promise((_, fail) => { reject = fail; });
			const loading = load().catch(() => {});
			const put = IDBObjectStore.prototype.put;
			window.restoreDraftWrites = () => { IDBObjectStore.prototype.put = put; };
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'entries') throw new DOMException('Disk is full', 'QuotaExceededError');
				return put.apply(this, args);
			};
			await saveEntry('2026-12-27', (day) => { day.note = 'Only copy of the pending draft'; });
			reject(new Error('Read failed during edit'));
			await loading;
			db.entries.toArray = read;
		});
		await run(a.page, 'synchronize').catch(() => {});
		// Pause automatic recovery so both manual-button outcomes are exercised deterministically.
		await a.page.evaluate(async () => (await import('/src/lib/db.ts')).db.cloud.update('account', { enabled: false }));
		await expect(a.page.locator('.banner')).toContainText("Your last change wasn't saved");
		await expect(note(a.page)).toHaveValue('Only copy of the pending draft');
		await shot(a.page, 'sync-unsaved-refresh', a.page.locator('.banner'));
		await a.page.getByRole('button', { name: 'Reload', exact: true }).click();
		await expect.poll(() => a.page.evaluate(async () => (await import('/src/lib/store.svelte.ts')).store.restoring)).toBe(false);
		await expect(note(a.page)).toHaveValue('Only copy of the pending draft');
		await expect(a.page.locator('.banner')).toContainText("Your last change wasn't saved");
		await a.page.evaluate(() => window.restoreDraftWrites());
		await a.page.getByRole('button', { name: 'Reload', exact: true }).click();
		await expect(a.page.locator('.banner')).toHaveCount(0);
		await a.page.evaluate(async () => (await import('/src/lib/db.ts')).db.cloud.update('account', { enabled: true }));
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		assert.equal(await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-27')).note), 'Only copy of the pending draft');
	});

	await t.test('a replacement backup queues deletions, and a paused journal cannot change account', async () => {
		await a.page.goto(`${origin}/backup`);
		await expect(a.page.getByRole('button', { name: 'Make a backup' })).toBeVisible();
		const file = await a.page.evaluate(async () => {
			const { makeBackup } = await import('/src/lib/backup.ts');
			return (await makeBackup((await import('/src/lib/settings.svelte.ts')).settings)).text();
		});
		await a.page.locator('input[type=file]').setInputFiles({ name: 'moodtracker-test.json', mimeType: 'application/json', buffer: Buffer.from(file) });
		await expect(a.page.getByRole('dialog')).toContainText('other devices');
		await a.page.getByRole('button', { name: 'Replace everything', exact: true }).click();
		await expect(a.page.getByRole('dialog')).toContainText('Replacing removes days');
		await shot(a.page, 'sync-restore-warning', a.page.getByRole('dialog'));
		await a.page.getByRole('button', { name: 'Go back' }).click();
		await a.page.keyboard.press('Escape');
		await a.page.evaluate(async () => {
			const { makeBackup, readBackup, restore } = await import('/src/lib/backup.ts');
			const { settings } = await import('/src/lib/settings.svelte.ts');
			const backup = await readBackup(await makeBackup(settings));
			backup.entries = []; backup.photos.clear();
			await restore(backup, 'replace');
		});
		await run(a.page, 'synchronize');
		await run(b.page, 'synchronize');
		await expect(note(b.page)).toHaveValue('');
		await run(a.page, 'disconnectCloud');
		await run(b.page, 'synchronize'); // disconnecting this device leaves the other session alive
		await a.context.addCookies([{ name: 'moodtracker_session', value: token('bob'), url: origin }]);
		await assert.rejects(run(a.page, 'connectCloud', 'bob'), /account_mismatch/);
		const bob = await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = 'bob'").first();
		assert.equal(bob.n, 0);
	});
	await t.test('invalid incoming application data cannot advance the device cursor', async () => {
		await run(b.page, 'synchronize');
		await idle(b.page);
		const before = await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.cloud.get('account')).cursor);
		const response = await b.context.request.post(`${origin}/api/operations`, { headers: { Origin: origin }, data: {
			operationId: 'invalid-payload', kind: 'entries', id: '2026-12-26', baseRevision: 0,
			data: { date: '2026-12-26', note: 123, photos: [], icons: [], scales: {}, updatedAt: 1 }
		} });
		assert.equal(response.status(), 400); // Worker and PWA enforce the same record contract
		await run(b.page, 'synchronize');
		const after = await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			return { cursor: (await db.cloud.get('account')).cursor, entry: await db.entries.get('2026-12-26') };
		});
		assert.equal(after.cursor, before);
		assert.equal(after.entry, undefined);
	});
	await t.test('an ended plan or full photo storage keeps changes on the device until sync is possible again', async () => {
		const day = '2026-12-25';
		const uploads = [];
		b.page.on('request', (request) => { if (request.method() === 'PUT') uploads.push(request.url().split('/').at(-1)); });
		const save = (note, photo) => b.page.evaluate(async ({ day, note, photo }) => {
			const { saveEntry } = await import('/src/lib/store.svelte.ts');
			const { db } = await import('/src/lib/db.ts');
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
			const jpeg = await (await fetch(canvas.toDataURL('image/webp'))).arrayBuffer();
			await saveEntry(day, (entry) => { entry.note = note; if (photo) entry.photos = [...entry.photos, photo]; }, photo && { id: photo, save: () => db.photos.put({ id: photo, jpeg }) });
		}, { day, note, photo });
		const stored = async () => JSON.parse((await db.prepare("SELECT data FROM records WHERE user_id = 'alice' AND id = ?").bind(day).first()).data);
		await b.context.route('**/api/**', (route) => route.abort()); // so only the requests below decide when it syncs
		await save('With a WebP photo', 'webp-photo');
		await b.context.unroute('**/api/**');
		await run(b.page, 'synchronize');
		await idle(b.page);
		await b.context.route('**/api/**', (route) => route.abort());
		await save('Only the note changed');
		await b.context.unroute('**/api/**');
		await run(b.page, 'synchronize');
		assert.equal((await stored()).note, 'Only the note changed');
		assert.deepEqual(uploads, ['webp-photo']); // not sent again with the note

		let billing = { plan: 'free', limit: 0, used: 0, launch: true };
		const session = async (route) => { const response = await route.fetch(); await route.fulfill({ response, json: { ...await response.json(), billing } }); };
		await b.context.route('**/api/session', session);
		await save('Written after the plan ended');
		await assert.rejects(run(b.page, 'synchronize'), /payment_required/);
		assert.equal((await stored()).note, 'Only the note changed');
		await b.page.goto(`${origin}/settings`);
		await expect(b.page.locator('.cloud')).toContainText('This account no longer has cloud sync');
		await expect(b.page.locator('.cloud')).toContainText('StarMood app for Android');

		billing = { plan: 'lifetime', limit: 500_000_000, used: 499_900_000, launch: false };
		await b.context.route('**/api/photos/**', (route) => route.request().method() === 'PUT' ? route.fulfill({ status: 413, json: { error: 'photo_storage_limit' } }) : route.fallback());
		await run(b.page, 'synchronize');
		assert.equal((await stored()).note, 'Written after the plan ended');
		await save('A photo that does not fit', 'second-photo');
		await expect(b.page.locator('.cloud')).toContainText('syncs when there is room');
		await expect(b.page.locator('.cloud')).toContainText('500 MB of 500 MB used');
		assert.deepEqual((await stored()).photos, ['webp-photo']);
		const { needs } = await b.page.evaluate(async () => (await import('/src/lib/db.ts')).db.outbox.toCollection().first());
		assert.ok(needs > 0 && needs < 1000);
		await b.context.unroute('**/api/photos/**');
		billing = { ...billing, used: billing.limit - needs + 1 };
		await run(b.page, 'synchronize');
		assert.deepEqual((await stored()).photos, ['webp-photo']);
		billing = { ...billing, used: billing.limit - needs }; // just enough for this one
		await run(b.page, 'synchronize');
		await idle(b.page);
		assert.deepEqual((await stored()).photos, ['webp-photo', 'second-photo']);

		// Saved, but the answer got lost. Then another device removed the photo and its space filled up.
		await b.context.route('**/api/operations', async (route) => { await route.fetch(); await route.abort(); });
		await save('Its answer got lost', 'third-photo');
		await assert.rejects(run(b.page, 'synchronize'));
		const { revision } = await db.prepare("SELECT revision FROM records WHERE user_id = 'alice' AND id = ?").bind(day).first();
		await b.context.unroute('**/api/operations');
		await b.context.route('**/api/changes**', (route) => route.fulfill({ json: { changes: [], cursor: Number(new URL(route.request().url()).searchParams.get('cursor')), hasMore: false } }));
		await b.context.route('**/api/photos/**', (route) => route.request().method() === 'PUT' ? route.fulfill({ status: 413, json: { error: 'photo_storage_limit' } }) : route.fallback());
		await run(b.page, 'synchronize');
		await idle(b.page);
		assert.equal(await b.page.evaluate(async () => (await import('/src/lib/db.ts')).db.outbox.count()), 0);
		assert.equal((await db.prepare("SELECT revision FROM records WHERE user_id = 'alice' AND id = ?").bind(day).first()).revision, revision);
		await b.context.unroute('**/api/photos/**');
		await b.context.unroute('**/api/changes**');
		await b.context.unroute('**/api/session');
	});
	await t.test('signing in with Google on a free account prompts for Premium Lifetime and allows skipping to offline', async () => {
		const fresh = await device('bob');
		await fresh.context.route('**/api/session', async (route) => {
			const response = await route.fetch();
			await route.fulfill({ response, json: { ...await response.json(), billing: { plan: 'free', limit: 0, used: 0, launch: true } } });
		});
		await fresh.context.route('**/api/auth/google', (route) => route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/settings?sync=connected")</script>' }));
		await fresh.page.goto(`${origin}/settings`);
		await fresh.page.evaluate(async () => { (await import('/src/lib/settings.svelte.ts')).settings.welcomed = false; });
		await fresh.page.goto(`${origin}/welcome`);
		await fresh.page.getByRole('link', { name: 'Continue with Google' }).click();
		await expect(fresh.page).toHaveURL(`${origin}/settings?sync=connected`);
		const dialog = fresh.page.getByRole('dialog', { name: 'Upgrade to Premium Lifetime' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText('bob@example.test');
		await dialog.getByRole('button', { name: 'Skip for now, use offline only (no cloud sync)' }).click();
		await expect(fresh.page).toHaveURL(`${origin}/welcome?offline=1`);
		await expect(fresh.page.getByRole('heading', { name: 'What would you like to keep an eye on?' })).toBeVisible();
		await fresh.page.getByRole('button', { name: 'Start' }).click();
		await expect(fresh.page).toHaveURL(`${origin}/?log`);
		// Returning from Google sign-in after already being welcomed closes the sheet and stays in Settings.
		await fresh.page.goto(`${origin}/settings?sync=connected`);
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Skip for now, use offline only (no cloud sync)' }).click();
		await expect(dialog).toBeHidden();
		await expect(fresh.page).toHaveURL(`${origin}/settings`);
		await fresh.context.close();
	});
	await t.test('a journal moves to another account after the person confirms it, and the old account keeps its copy', async () => {
		const mover = await device('alice-b');
		await mover.page.goto(`${origin}/entry?date=2026-12-05`);
		await note(mover.page).fill('Moves along');
		await expect.poll(() => mover.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.get('2026-12-05'))?.note)).toBe('Moves along');
		await connect(mover.page);
		const count = async (user) => (await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = ? AND kind = 'entries' AND data IS NOT NULL").bind(user).first()).n;
		const alice = await count('alice');
		await db.prepare("INSERT INTO records (user_id, kind, id, revision, data, operation_id) VALUES ('bob', 'entries', '2026-12-05', 1, ?, 'seed')").bind(JSON.stringify({ date: '2026-12-05', scales: {}, icons: [], note: 'Already with Bob', photos: [], updatedAt: 1 })).run();
		await run(mover.page, 'disconnectCloud');
		await db.prepare("INSERT INTO sessions VALUES (?, 'alice', ?)").bind(token(token('alice-b')), Math.floor(Date.now() / 1000) + 3600).run(); // for the tests after this one
		await mover.context.addCookies([{ name: 'moodtracker_session', value: token('bob'), url: origin }]);
		await mover.page.goto(`${origin}/settings`);
		await expect(mover.page.locator('.cloud')).toContainText('move the journal to this one');
		await mover.page.getByRole('button', { name: 'Move to this account' }).click();
		const sheet = mover.page.getByRole('dialog', { name: 'Move this journal to another account?' });
		await expect(sheet).toContainText('From alice@example.test to bob@example.test');
		await expect(sheet.locator('dl div').last()).toHaveText(/^In both, will be combined\s*1 day$/);
		await shot(mover.page, 'sync-move', sheet);
		await sheet.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(sheet).toBeHidden({ timeout: 20_000 });
		await idle(mover.page);
		assert.equal(await count('alice'), alice);
		assert.equal(await count('bob'), await mover.page.evaluate(async () => (await import('/src/lib/db.ts')).db.entries.count()));
		assert.match(JSON.parse((await db.prepare("SELECT data FROM records WHERE user_id = 'bob' AND id = '2026-12-05'").first()).data).note, /Already with Bob[^]*Moves along/);
		await expect(mover.page.locator('.account')).toHaveText('bob@example.test');
		await mover.context.close();
		await run(b.page, 'synchronize'); // it has that day now too
		await idle(b.page);
	});
	await t.test('deleting the account empties the cloud, keeps every journal, and a new account can take over', async () => {
		const other = await device('alice-b');
		// The settings already in the cloud, so that connecting has nothing to ask.
		await other.context.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ welcomed: true, language: 'en', installDismissed: true, theme: 'dark', weekStart: 1 })));
		await connect(other.page);
		const days = (page) => page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.entries.toArray()).map(({ date, note }) => `${date} ${note}`));
		const before = await days(b.page);
		assert.ok(before.length > 0);
		await b.page.goto(`${origin}/settings`);
		await idle(b.page);
		await b.page.getByRole('button', { name: 'Delete account' }).click();
		const sheet = b.page.getByRole('dialog', { name: 'Delete this account?' });
		await expect(sheet).toContainText('alice@example.test');
		await shot(b.page, 'delete-account', sheet);
		// The server deletes it, but the answer is lost on the way.
		await b.page.route('**/api/account/delete', async (route) => { await route.fetch(); await route.abort(); });
		await sheet.getByRole('button', { name: 'Delete account' }).click();
		await expect(b.page.locator('.cloud')).toContainText('Your account was deleted.');
		await expect(b.page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
		assert.deepEqual(await days(b.page), before);
		for (const table of ['records', 'changes', 'operations', 'photo_uploads', 'sessions']) assert.equal((await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = 'alice'`).first()).n, 0);
		assert.equal(await b.page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); return await db.cloud.count() + await db.cloudRecords.count() + await db.outbox.count() + await db.cloudPhotos.count(); }), 0);

		await assert.rejects(run(other.page, 'synchronize'), /login_required/);
		await db.prepare("INSERT INTO users VALUES ('alice-again', 'alice-again', 'alice@example.test')").run();
		await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(token(token('alice-b')), 'alice-again', Math.floor(Date.now() / 1000) + 3600).run();
		await other.page.goto(`${origin}/settings`);
		await expect(other.page.locator('.cloud')).toContainText('Your earlier account was deleted');
		await connect(other.page);
		assert.deepEqual(await days(other.page), before);
		assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = 'alice-again' AND kind = 'entries' AND data IS NOT NULL").first()).n, before.length);
		// The ordinary way, with an answer.
		await other.page.getByRole('button', { name: 'Delete account' }).click();
		await other.page.getByRole('dialog', { name: 'Delete this account?' }).getByRole('button', { name: 'Delete account' }).click();
		await expect(other.page.locator('.cloud')).toContainText('Your account was deleted.');
		assert.equal(await db.prepare("SELECT 1 FROM users WHERE id = 'alice-again'").first(), null);
		assert.equal(await other.page.evaluate(async () => (await import('/src/lib/db.ts')).db.cloud.count()), 0);
		assert.deepEqual(await days(other.page), before);
		await other.context.close();
	});
	if (process.env.SYNC_SHOTS) {
		const local = await device();
		await local.page.goto(`${origin}/settings`);
		await expect(local.page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
		await shot(local.page, 'sync-local');
		await local.page.evaluate(async () => { const { settings } = await import('/src/lib/settings.svelte.ts'); settings.language = 'id'; settings.theme = 'dark'; });
		await local.page.setViewportSize({ width: 834, height: 1194 });
		await expect(local.page.getByRole('link', { name: 'Lanjutkan dengan Google' })).toBeVisible();
		await shot(local.page, 'sync-local-id-ipad');
	}
});
