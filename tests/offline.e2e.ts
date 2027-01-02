import { expect, test, type Page } from '@playwright/test';

/** Waits for a safety-plan text to be on the disk: leaving the page right after typing can stop the write. */
const planSaved = (page: Page, text: string) => expect.poll(() => page.evaluate(() => new Promise<string[]>((done) => {
	const open = indexedDB.open('moodtracker');
	open.onsuccess = () => {
		const read = open.result.transaction('plan').objectStore('plan').getAll();
		read.onsuccess = () => { open.result.close(); done(read.result.map(({ value }) => value)); };
	};
}))).toContain(text);

test.beforeEach(async ({ page, context }) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller); // every file is stored, and this first visit uses them
	await context.setOffline(true);
	await page.getByRole('button', { name: 'Continue without an account' }).click();
	await page.getByRole('button', { name: 'Start' }).click(); // a new person sees the welcome screen first
	await page.waitForURL('/?log');
});

test('the safety plan persists offline and the breathing guide completes four cycles', async ({ page }) => {
	await page.goto('/support');
	const grounding = page.getByRole('textbox', { name: 'What helps me feel grounded' });
	await grounding.fill('Sit with a friend and name five things I can see.');
	await planSaved(page, 'Sit with a friend and name five things I can see.');
	await page.goto('/settings');
	await page.getByRole('link', { name: 'Calm & support' }).click();
	await expect(grounding).toHaveValue('Sit with a friend and name five things I can see.');
	await page.reload();
	await expect(grounding).toHaveValue('Sit with a friend and name five things I can see.');
	await page.clock.install();
	await page.getByRole('button', { name: 'Start breathing guide' }).click();
	await expect(page.getByRole('status')).toHaveText('Breathe in');
	await page.clock.runFor(4000);
	await expect(page.getByRole('status')).toHaveText('Hold gently');
	await page.clock.runFor(4000);
	await expect(page.getByRole('status')).toHaveText('Breathe out');
	await page.clock.runFor(4000);
	await expect(page.getByRole('status')).toHaveText('Rest');
	await page.clock.runFor(52000);
	await expect(page.getByRole('status')).toHaveText('Back to your own rhythm');
	await page.getByRole('button', { name: '4-7-8 breathing' }).click();
	await page.getByRole('button', { name: 'Start breathing guide' }).click();
	await page.clock.runFor(4000);
	await expect(page.getByRole('status')).toHaveText('Hold gently');
	await page.clock.runFor(7000);
	await expect(page.getByRole('status')).toHaveText('Breathe out');
	await page.clock.runFor(8000);
	await expect(page.getByRole('status')).toHaveText('Breathe in');
	await page.getByRole('button', { name: 'Stop breathing guide' }).click();
	await page.clock.runFor(76000);
	await expect(page.getByRole('status')).toHaveText('Breathe at a comfortable pace');
});

for (const how of ['merge', 'replace'] as const) test(`an unsaved plan in another window cannot undo a ${how}`, async ({ page, context }) => {
	await page.goto('/support');
	const grounding = page.getByRole('textbox', { name: 'What helps me feel grounded' });
	await grounding.fill('Instructions in the backup');
	await page.goto('/backup');
	await page.getByRole('button', { name: 'Make a backup' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save to this device' }).click();
	const file = await (await download).path();
	const other = await context.newPage();
	await other.goto('/support');
	await other.evaluate(() => {
		const put = IDBObjectStore.prototype.put;
		Object.assign(window, { failPlan: true });
		IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
			if (this.name === 'plan' && (window as unknown as { failPlan: boolean }).failPlan) throw new DOMException('full', 'QuotaExceededError');
			return put.apply(this, args);
		};
	});
	const pending = other.getByRole('textbox', { name: 'What helps me feel grounded' });
	await pending.fill('Unsaved text I can still copy');
	await expect(other.getByRole('alert')).toContainText("Your last change wasn't saved");
	await page.goto('/support');
	await grounding.fill('Newer local instructions');
	await page.goto('/backup');
	await page.getByLabel('Restore a backup').setInputFiles(file);
	await page.getByRole('button', { name: how === 'merge' ? 'Merge' : 'Replace everything', exact: true }).click();
	if (how === 'replace') {
		await page.waitForTimeout(600); // replacement requires a second deliberate tap
		await page.getByRole('button', { name: 'Replace everything', exact: true }).click();
	}
	await expect(page.getByRole('alert')).toContainText('Done.');
	await other.evaluate(() => Object.assign(window, { failPlan: false }));
	await other.getByRole('textbox', { name: 'People I can reach out to' }).fill('Another pending edit');
	await page.goto('/support');
	await page.reload();
	await expect(grounding).toHaveValue(how === 'merge' ? 'Newer local instructions' : 'Instructions in the backup');
	await expect(other.getByRole('alert')).toContainText('Another window restored your safety plan');
	await expect(pending).toHaveValue('Unsaved text I can still copy');
	await expect(pending).toHaveAttribute('readonly', '');
	await other.getByRole('button', { name: 'Back', exact: true }).click();
	await other.getByRole('link', { name: 'Settings', exact: true }).click();
	await other.getByRole('link', { name: 'Backup & export', exact: true }).click();
	await other.getByRole('button', { name: 'Make a backup' }).click();
	await expect(other.getByText('Your backup is not ready because some changes are unsaved. Follow the warning at the top of the app, then try again.')).toBeVisible();
	await expect(other.getByRole('button', { name: 'Save to this device' })).toHaveCount(0);
});

test('a committed restore restarts a failed refresh and still applies backup settings', async ({ page }) => {
	await page.goto('/settings');
	await page.getByText('Dark', { exact: true }).click();
	await page.goto('/support');
	const grounding = page.getByRole('textbox', { name: 'What helps me feel grounded' });
	await grounding.fill('Restored instructions');
	await page.goto('/backup');
	await page.getByRole('button', { name: 'Make a backup' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save to this device' }).click();
	const file = await (await download).path();
	await page.goto('/settings');
	await page.getByText('Light', { exact: true }).click();
	await page.goto('/support');
	await grounding.fill('Before replacement');
	await page.goto('/backup');
	await page.getByLabel('Restore a backup').setInputFiles(file);
	await page.getByRole('button', { name: 'Replace everything', exact: true }).click();
	await page.evaluate(() => {
		let committed = false;
		const put = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
			if (this.name === 'meta') committed = true;
			return put.apply(this, args);
		};
		const get = IDBObjectStore.prototype.getAll;
		IDBObjectStore.prototype.getAll = function (...args: Parameters<typeof get>) {
			if (this.name === 'plan' && committed) throw new DOMException('Read unavailable', 'UnknownError');
			return get.apply(this, args);
		};
	});
	await page.waitForTimeout(600);
	const reloaded = page.waitForEvent('load');
	await page.getByRole('button', { name: 'Replace everything', exact: true }).click();
	await reloaded;
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.goto('/support');
	await expect(grounding).toHaveValue('Restored instructions');
});

test('every tab opens without a network', async ({ page }) => {
	for (const path of ['/', '/report', '/journal', '/settings']) {
		await page.goto(path);
		await expect(page.getByRole('navigation')).toBeVisible();
	}
});

test('the question can be opened from a link', async ({ page }) => {
	await page.goto('/?log');
	await expect(page.getByRole('dialog', { name: 'How was your day?' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a day logged without a network is there after a restart', async ({ page }) => {
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.getByRole('button', { name: 'Hobbies' }).click(); // waits under 'Log more'
	await page.getByRole('button', { name: 'walk' }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
});

test('a question goes below what is written, and takes the place of one without an answer', async ({ page }) => {
	await page.goto('/entry');
	const note = page.getByRole('textbox', { name: "Today's note" });
	const ask = async (question: string) => {
		await page.getByRole('button', { name: 'Need an idea?' }).click();
		await page.getByRole('button', { name: question }).click();
	};
	await note.fill('Slept badly.');
	await ask('What helped me');
	await ask('What changed my mood');
	await page.keyboard.type('A long walk.'); // the cursor waits below the question
	await ask('What helped me');
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(note).toHaveValue('Slept badly.\n\n> What changed my mood or energy today?\nA long walk.\n\n> What helped me today, even a little?\n');
});

test('a deleted day stays deleted when going back leaves the page', async ({ page }) => {
	await page.goto('/entry'); // opened by its address, so the page before it is a separate one
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.getByRole('button', { name: 'Delete this day' }).click();
	await page.evaluate(() => { // keeps the database busy for 300 ms, so the deletion has to wait its turn
		const open = indexedDB.open('moodtracker');
		open.onsuccess = () => {
			const days = open.result.transaction('entries', 'readwrite').objectStore('entries');
			const until = performance.now() + 300;
			const again = () => { if (performance.now() < until) days.count().onsuccess = again; };
			again();
		};
		return new Promise((done) => { open.addEventListener('success', done); });
	});
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.waitForURL((url) => url.pathname === '/');
	await page.goto('/entry');
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('changes made in two windows are all kept', async ({ page, context }) => {
	const other = await context.newPage();
	await page.goto('/settings');
	await other.goto('/settings');
	await page.getByText('Dark', { exact: true }).click();
	await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
	await other.getByText('Monday', { exact: true }).click();

	const icon = async (window: typeof page, name: string) => {
		await window.locator('dialog[open]').getByLabel('Name').fill(name);
		await window.getByRole('button', { name: 'Save' }).click();
	};
	await page.goto('/customize');
	await other.goto('/customize');
	await page.locator('#new-hobbies').click(); // this sheet stays open while the other window saves
	await other.locator('#new-hobbies').click();
	await icon(other, 'padel');
	await expect(page.getByRole('button', { name: 'padel', includeHidden: true })).toBeAttached();
	await icon(page, 'chess');

	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByRole('button', { name: 'padel' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'chess' })).toBeVisible();
	await page.goto('/settings');
	await expect(page.getByRole('radio', { name: 'Monday' })).toBeChecked();
});

test('a backup brings the days to a device that starts empty', async ({ page, browser, baseURL }) => {
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.getByRole('button', { name: 'Hobbies' }).click();
	await page.getByRole('button', { name: 'walk' }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.goto('/support');
	await page.getByRole('textbox', { name: 'People I can reach out to' }).fill('Call a trusted friend');
	await planSaved(page, 'Call a trusted friend');
	await page.goto('/backup');
	await page.getByRole('button', { name: 'Make a backup' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save to this device' }).click();
	const file = await (await download).path();

	const device = await browser.newContext({ baseURL });
	const other = await device.newPage();
	await other.goto('/welcome');
	await other.getByLabel('Restore a backup').setInputFiles(file);
	await other.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
	await other.waitForURL('/');
	await other.goto('/entry');
	await expect(other.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(other.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
	await other.goto('/support');
	await expect(other.getByRole('textbox', { name: 'People I can reach out to' })).toHaveValue('Call a trusted friend');
	await device.close();
});

test('a tap in another window does not undo a restore', async ({ page, context }) => {
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.goto('/backup');
	await page.getByRole('button', { name: 'Make a backup' }).click();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save to this device' }).click();
	const file = await (await download).path();

	const other = await context.newPage();
	await other.goto('/entry');
	await other.getByRole('button', { name: 'awful', exact: true }).click();
	await other.getByRole('button', { name: 'Hobbies' }).click();
	await page.getByLabel('Restore a backup').setInputFiles(file);
	await page.getByRole('button', { name: 'Replace everything' }).click();
	await page.waitForTimeout(600); // a double tap doesn't confirm
	await other.evaluate(() => { // keeps the database busy for a second, as a large backup on a slow phone would
		const open = indexedDB.open('moodtracker');
		open.onsuccess = () => {
			const days = open.result.transaction(open.result.objectStoreNames, 'readwrite').objectStore('entries');
			const until = performance.now() + 1000;
			const again = () => { if (performance.now() < until) days.count().onsuccess = again; };
			again();
		};
		return new Promise((done) => { open.addEventListener('success', done); });
	});
	await page.getByRole('button', { name: 'Replace everything' }).click();
	await expect(other.getByRole('dialog', { name: 'Restoring' })).toBeVisible();
	await other.getByRole('button', { name: 'walk', includeHidden: true }).click(); // waits until nothing lies above it
	await expect(other.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await other.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await other.reload();
	await expect(other.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(other.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
});

test('the PIN is asked for after a restart, and Escape does not get around it', async ({ page }) => {
	await page.goto('/settings');
	await page.getByRole('button', { name: 'PIN lock' }).click();
	await page.getByRole('heading', { name: 'Choose four digits' }).waitFor();
	await page.keyboard.type('2580');
	await page.getByRole('heading', { name: 'Enter it once more' }).waitFor();
	await page.keyboard.type('2580');
	await expect(page.getByRole('button', { name: 'PIN lock On' })).toBeVisible();
	await page.reload();
	const lock = page.getByRole('dialog', { name: 'Locked' });
	await expect(lock).toBeVisible();
	for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
	await expect(lock).toBeVisible();
	await page.keyboard.type('2581');
	await expect(lock.getByText('Wrong PIN')).toBeVisible();
	await page.keyboard.type('2580');
	await expect(lock).toBeHidden();
});

test('daily goals persist offline, can be unchecked and removed', async ({ page }) => {
	await page.goto('/entry');
	const card = page.getByRole('group', { name: 'Daily Goals' });
	await card.getByText('+ Add goal').click();
	const editor = page.getByRole('dialog');
	await editor.getByLabel('Name').fill('Walk outside');
	await editor.getByText('Today only').click();
	await editor.getByText('Save').click();
	const check = card.getByRole('button', { name: 'Walk outside', exact: true });
	await check.click();
	await expect(card).toContainText('1 of 1 completed');
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(check).toHaveAttribute('aria-pressed', 'true');
	await check.click();
	await expect(card).toContainText('0 of 1 completed');
	await card.getByText('Walk outside').click();
	await editor.getByRole('button', { name: 'Remove' }).click();
	await editor.getByRole('button', { name: 'Remove' }).click();
	await expect(check).toHaveCount(0);
});

test('a goal draft survives midnight, and a reminder waits behind an open sheet', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-12-30T23:50:00+07:00') });
	await page.goto('/entry?date=2026-12-30');
	const card = page.getByRole('group', { name: 'Daily Goals' });
	const editor = page.getByRole('dialog');
	await card.getByText('+ Add goal').click();
	await editor.getByLabel('Name').fill('Stretch');
	await editor.getByLabel('In-app reminder').check();
	await editor.getByLabel('Reminder time').fill('23:52');
	await editor.getByText('Save').click();
	await card.getByText('+ Add goal').click();
	await editor.getByLabel('Name').fill('Late idea');
	await page.clock.runFor('03:00');
	const reminder = page.getByText('Goal reminder');
	await expect(reminder).toBeVisible();
	await page.clock.runFor('08:00');
	await expect(editor.getByRole('alert')).toContainText('This day is over');
	await expect(editor.getByLabel('Name')).toHaveValue('Late idea');
	await expect(editor.getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('the report counts days in a row, and its mood graph opens and marks days', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-30T12:00:00+07:00'));
	await page.goto('/');
	await page.evaluate(() => new Promise<void>((done, fail) => {
		const open = indexedDB.open('moodtracker');
		open.onsuccess = () => {
			const write = open.result.transaction('entries', 'readwrite');
			write.oncomplete = () => { open.result.close(); done(); };
			write.onabort = () => fail(write.error);
			for (const [day, mood, icons] of [[20, 1, []], [27, 5, ['hobbies.walk']], [28, 3, []], [29, 4, ['hobbies.walk']]] as const)
				write.objectStore('entries').put({ date: `2026-12-${day}`, mood, icons: [...icons], scales: {}, note: '', photos: [], updatedAt: 1 });
		};
	}));
	await page.goto('/report');
	const row = page.locator('.card', { hasText: 'Days in a row' });
	await expect(row).toContainText('Now: 3 days');
	await expect(row).toContainText('Longest: 3 days');
	await expect(row.getByRole('link', { name: 'Today: Not logged' })).toBeVisible();

	const flow = page.locator('.card', { hasText: 'Mood Flow' });
	await expect(flow.getByRole('link')).toContainText('Tue, Dec 29 · good');
	await flow.locator('.chart').click({ position: { x: 60, y: 60 } }); // the nearest rated day, not the empty one under the finger
	await expect(flow.getByRole('link')).toContainText('Sun, Dec 20 · awful');
	await flow.getByRole('slider').press('ArrowRight');
	await expect(flow.getByRole('link')).toContainText('Sun, Dec 27 · great');
	await flow.getByRole('button', { name: 'Mark the days with an icon' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'walk' }).click();
	await expect(flow).toContainText('2 days, average mood 4.5');
	await expect(flow.locator('.mark')).toHaveCount(2);
	await flow.getByRole('link').click();
	await expect(page).toHaveURL(/entry\?date=2026-12-27/);

	// A missed day that is filled in joins the row.
	await page.goto('/report');
	await row.getByRole('link', { name: 'Saturday, December 26: Not logged' }).click();
	await page.getByRole('textbox', { name: "Today's note" }).or(page.getByRole('textbox', { name: /note/i })).first().fill('Filled in later');
	await page.waitForTimeout(500);
	await page.goto('/report');
	await expect(row).toContainText('Now: 4 days');

	await page.goto('/settings');
	await page.getByRole('switch', { name: 'Show days in a row' }).uncheck();
	await page.goto('/report');
	await expect(flow).toBeVisible();
	await expect(row).toHaveCount(0);
});

test('the app takes a ready or a mixed color, keeps it, and stays readable in every one', async ({ page, browser }) => {
	const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-strong') + getComputedStyle(document.body).backgroundColor);
	await page.goto('/settings');
	const starlight = await accent();
	await page.getByRole('button', { name: /App color/ }).click();
	await page.getByText('Ocean', { exact: true }).click();
	await expect.poll(accent).not.toBe(starlight);
	await expect(page.getByRole('slider')).toHaveCount(0);
	await page.getByText('Your own', { exact: true }).last().click();
	await page.getByRole('slider', { name: 'Color', exact: true }).fill('320');
	await page.getByRole('slider', { name: 'Color strength' }).fill('0.6');
	const own = (on = page) => on.evaluate(() => [document.documentElement.style.getPropertyValue('--hue'), document.documentElement.style.getPropertyValue('--strength'), document.documentElement.hasAttribute('data-colour')]);
	await expect.poll(() => own()).toEqual(['320', '0.6', true]);
	await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', /^#[0-9a-f]{6}$/); // also for a phone that doesn't know oklch()

	// Before the app itself starts, so nothing flashes green. The service worker would still serve the scripts, so this visit has none.
	const bare = await browser.newContext({ serviceWorkers: 'block', storageState: await page.context().storageState() });
	const first = await bare.newPage();
	await first.route('**/_app/**/*.js', (route) => route.abort());
	await first.goto('/settings');
	expect(await own(first)).toEqual(['320', '0.6', true]);
	await expect(first.getByRole('button')).toHaveCount(0); // the app didn't start
	await bare.close();
	await page.reload();
	await expect(page.getByRole('button', { name: /App color/ })).toContainText('Your own');

	// The status bar follows, also with less motion, when every change is a very short transition.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.getByRole('button', { name: /App color/ }).click();
	const bar = () => page.locator('meta[name=theme-color]').getAttribute('content');
	const before = await bar();
	await page.getByText('Rose', { exact: true }).click();
	await expect.poll(bar).not.toBe(before);
	const rose = await bar();
	await page.getByText('Ocean', { exact: true }).click();
	await expect.poll(bar).not.toBe(rose);
	await page.getByText('Rose', { exact: true }).click();
	await expect.poll(bar).toBe(rose);
	await page.keyboard.press('Escape');
	await page.emulateMedia({ reducedMotion: null });

	const worst = await page.evaluate(() => {
		const root = document.documentElement;
		const probe = document.body.appendChild(document.createElement('p'));
		const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const light = (name: string) => {
			probe.style.color = name.startsWith('#') ? name : `var(${name})`;
			context.fillStyle = getComputedStyle(probe).color;
			context.fillRect(0, 0, 1, 1);
			const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
		};
		const pairs = [['--on-accent', '--accent-strong'], ['--soft-text', '--soft'], ['--soft-text', '--paper'], ...['--bg', '--card', '--inset'].flatMap((back) => [['--accent-text', back], ['--muted', back], ['--text', back]]), ['--muted', '--tile']];
		let worst = { contrast: 99, where: '' };
		const colours = [['starlight', 0, 0], ['leaf', 0, 0], ...Array.from({ length: 24 }, (_, i) => [0, 0.7, 1.4].map((strength) => ['own', i * 15, strength])).flat()] as [string, number, number][];
		for (const theme of ['light', 'dark']) for (const [colour, hue, strength] of colours) {
			root.dataset.theme = theme;
			root.dataset.colour = colour;
			root.style.setProperty('--hue', `${hue}`);
			root.style.setProperty('--strength', `${strength}`);
			for (const [text, back] of pairs) {
				const [a, b] = [light(text), light(back)];
				const contrast = Math.max(a, b) / Math.min(a, b);
				if (contrast < worst.contrast) worst = { contrast, where: `${text} on ${back}, ${colour}, ${theme}, hue ${hue}, strength ${strength}` };
			}
		}
		return worst;
	});
	expect(worst.contrast, worst.where).toBeGreaterThanOrEqual(4.5);
});

test('a mood theme without faces names the moods, also in the picture of the month', async ({ page }) => {
	await page.goto('/settings');
	await page.getByRole('button', { name: /Mood theme/ }).click();
	const themes = page.getByRole('dialog');
	for (const name of ['Stars', 'Beans', 'Sky', 'Garden', 'Growing plant', 'Lantern', 'Cup of tea']) await expect(themes.getByText(name, { exact: true })).toBeAttached();
	await themes.getByText('Cup of tea', { exact: true }).click();
	await page.goto('/entry');
	await expect(page.locator('.beans')).toContainText('awful');
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await expect.poll(() => page.evaluate(() => new Promise<number>((done) => {
		const open = indexedDB.open('moodtracker');
		open.onsuccess = () => {
			const count = open.result.transaction('entries').objectStore('entries').count();
			count.onsuccess = () => { open.result.close(); done(count.result); };
		};
	}))).toBe(1); // a reload can overtake the save
	await page.reload();
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.beans')).toContainText('awful');
	await page.goto('/report');
	await page.getByRole('button', { name: 'Share this month' }).click();
	const picture = page.getByRole('dialog').locator('img');
	await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1080);
	await page.goto('/settings');
	await page.getByRole('button', { name: /Mood theme/ }).click();
	await themes.getByText('Beans', { exact: true }).click();
	await page.goto('/entry');
	await expect(page.locator('.beans')).not.toContainText('awful');
});
