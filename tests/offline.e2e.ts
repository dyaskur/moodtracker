import { expect, test } from '@playwright/test';

test('opens without a network', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); // every file is stored now
	await context.setOffline(true);
	await page.goto('/');
	await expect(page.getByRole('heading').first()).toBeVisible();
});
