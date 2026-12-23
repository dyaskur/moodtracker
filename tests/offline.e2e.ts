import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, context }) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller); // every file is stored, and this first visit uses them
	await context.setOffline(true);
	await page.getByRole('button', { name: 'Start' }).click(); // a new person sees the welcome screen first
	await page.waitForURL('/?log');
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
	await page.getByRole('button', { name: 'walk' }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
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
