import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); // every file is stored now
	await context.setOffline(true);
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
	await page.goto('/');
	await page.getByRole('button', { name: 'Log today' }).click();
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.getByRole('button', { name: 'walk' }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
});
