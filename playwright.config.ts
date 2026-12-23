import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	webServer: { command: 'npm run build && npm run preview', port: 4173 },
	testMatch: '**/*.e2e.{ts,js}',
	use: { ...devices['Pixel 7'], channel: 'chrome', timezoneId: 'Asia/Jakarta' }
});
