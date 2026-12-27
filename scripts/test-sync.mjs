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
		const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
	const run = async (page, method) => {
		// Match the UI: its controls stay disabled while an automatic sync is running.
		await expect.poll(() => page.evaluate(async () => (await import('/src/lib/sync.ts')).sync.busy)).toBe(false);
		return page.evaluate(async (method) => {
			const cloud = await import('/src/lib/sync.ts');
			if (cloud.sync.busy) throw new Error('A sync started before the test action');
			await cloud[method]();
			if (cloud.sync.error) throw new Error(cloud.sync.error);
		}, method);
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
		await page.getByRole('button', { name: 'Connect this journal', exact: true }).click();
		await expect(page.getByRole('dialog')).toContainText('alice@example.test');
		await shot(page, 'sync-confirm', page.getByRole('dialog', { name: 'Connect this journal' }));
		await page.getByRole('button', { name: 'Confirm and sync' }).click();
		await expect(page.getByRole('dialog', { name: 'Connect this journal' })).toBeHidden({ timeout: 20_000 });
		await idle(page);
	};
	await a.page.goto(`${origin}/entry?date=2026-12-27`);
	await note(a.page).fill('A quiet morning before connecting');
	assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM records').first()).n, 0);
	await connect(a.page);
	await shot(a.page, 'sync-connected');
	await connect(b.page);
	await b.page.goto(`${origin}/entry?date=2026-12-27`);
	await expect(note(b.page)).toHaveValue('A quiet morning before connecting');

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
		await a.page.getByText('This device', { exact: true }).click();
		await a.page.getByText('Cloud version', { exact: true }).click();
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

	await t.test('lost acknowledgements retry the same operation, preserving later edits', async () => {
		await a.page.goto(`${origin}/entry?date=2026-12-27`);
		await a.context.route('**/api/operations', async (route) => { await route.fetch(); await route.abort(); });
		await note(a.page).fill('Committed but response lost');
		await run(a.page, 'synchronize').catch(() => {});
		await a.context.route('**/api/**', (route) => route.abort());
		await note(a.page).fill('New edit after the lost response');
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
		await run(b.page, 'synchronize');
		await a.context.unroute('**/api/operations');
		await run(a.page, 'synchronize');
		await idle(a.page);
		await expect(note(a.page)).toHaveValue('Newer version from the other device');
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

	await t.test('a replacement backup queues deletions, and a paused journal cannot change account', async () => {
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
		await assert.rejects(run(a.page, 'connectCloud'), /account_mismatch/);
		const bob = await db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = 'bob'").first();
		assert.equal(bob.n, 0);
	});
	await t.test('invalid incoming application data cannot advance the device cursor', async () => {
		const before = await b.page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.cloud.get('account')).cursor);
		const response = await b.context.request.post(`${origin}/api/operations`, { headers: { Origin: origin }, data: {
			operationId: 'invalid-payload', kind: 'entries', id: '2026-12-26', baseRevision: 0,
			data: { date: '2026-12-26', note: 123, photos: [], icons: [], scales: {}, updatedAt: 1 }
		} });
		assert.equal(response.status(), 200); // server envelope is valid, but the app payload is not
		await assert.rejects(run(b.page, 'synchronize'), /invalid_response/);
		const after = await b.page.evaluate(async () => {
			const { db } = await import('/src/lib/db.ts');
			return { cursor: (await db.cloud.get('account')).cursor, entry: await db.entries.get('2026-12-26') };
		});
		assert.equal(after.cursor, before);
		assert.equal(after.entry, undefined);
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
