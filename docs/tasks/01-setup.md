# 01 Project setup

After this task an empty app opens without a network. Every later task keeps it that way.

## Steps

1. Create the project in this folder. The command leaves `docs/` alone.

   ```sh
   npx --yes sv@latest create . --template minimal --types ts --add sveltekit-adapter=adapter:static vitest=usages:unit playwright=demo:no --install npm --no-dir-check --no-download-check
   npm install dexie svelte-dnd-action
   npm install -D @iconify-json/fluent-emoji-flat fake-indexeddb
   rm -rf src/lib/vitest-examples src/lib/assets src/lib/index.ts src/routes/page.svelte.e2e.ts
   git init
   echo '/.amp/in/' >> .git/info/exclude
   ```

2. In `vite.config.ts`, add `env: { TZ: 'Asia/Jakarta' }` below `environment: 'node'`. Tests then run in a timezone where date mistakes show.
3. In `package.json`, change the `test:e2e` script to `playwright test`. The tests use the Chrome you already have, so there is nothing to download.
4. Add the files below, then draw the app icons with `node scripts/app-icons.mjs`.

## Files

`tsconfig.json`

```json
{
	"extends": "$app/tsconfig",
	"compilerOptions": { "strict": true },
	"include": ["src", "vite.config.ts", "playwright.config.ts", "tests"],
	"exclude": ["src/service-worker"]
}
```

`playwright.config.ts`

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	webServer: { command: 'npm run build && npm run preview', port: 4173 },
	testMatch: '**/*.e2e.{ts,js}',
	use: { ...devices['Pixel 7'], channel: 'chrome', timezoneId: 'Asia/Jakarta' }
});
```

`src/routes/+layout.ts`

```ts
export const prerender = true;
export const ssr = false;
```

`ssr = false` keeps browser-only code out of the build, and `prerender = true` turns every page into a file the service worker can store.

`src/routes/+layout.svelte`

```svelte
<script lang="ts">
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
</script>

{@render children()}
```

`src/app.html`

```html
<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
		<meta name="text-scale" content="scale" />
		<title>Moodtracker</title>
		<link rel="manifest" href="/manifest.webmanifest" />
		<link rel="icon" href="/app-icons/icon.svg" type="image/svg+xml" />
		<link rel="apple-touch-icon" href="/app-icons/apple-touch-icon.png" />
		<script>
			// Runs before the first paint, so a chosen dark theme never flashes white.
			document.documentElement.dataset.theme = JSON.parse(localStorage.getItem('settings') ?? '{}').theme ?? 'system';
		</script>
		%sveltekit.head%
	</head>
	<body data-sveltekit-preload-data="hover">
		<div style="display: contents">%sveltekit.body%</div>
	</body>
</html>
```

`static/manifest.webmanifest`

```json
{
	"name": "Moodtracker",
	"short_name": "Mood",
	"id": "/",
	"start_url": "/",
	"display": "standalone",
	"orientation": "portrait",
	"background_color": "#F2F3ED",
	"theme_color": "#F2F3ED",
	"icons": [
		{ "src": "/app-icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
		{ "src": "/app-icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
		{ "src": "/app-icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
	]
}
```

`src/service-worker/index.ts`

```ts
import { self } from '$app/service-worker';
import { version } from '$app/env';
import { immutable, assets, prerendered } from '$app/manifest';
import { resolve } from '$app/paths';

const CACHE = `app-${version}`;
const FILES = [...immutable, ...assets, ...prerendered].map(({ path }) => resolve(path as '/'));

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()) // or the very first visit stays online-only until it is reloaded
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
	event.respondWith(
		caches.open(CACHE).then(async (cache) => (await cache.match(url.pathname)) ?? fetch(event.request))
	);
});
```

It looks up the path without the query, so `/entry?date=2026-12-22` finds the stored `/entry` page. A new version installs in the background and takes over the next time the app is opened from closed.

`src/service-worker/tsconfig.json`

```json
{ "extends": "$app/tsconfig/service-worker" }
```

`scripts/app-icons.mjs`

```js
// Draws the app icons from the bean into static/app-icons. Run again only when the icon changes: node scripts/app-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const bean = `<path fill="#B7D68A" d="M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z"/>
<path fill="none" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round" d="M39 55q11 10 22 0"/>
<g fill="#1E1E1E"><circle cx="35" cy="42" r="4"/><circle cx="65" cy="42" r="4"/></g>`;
// The bean fills 62% of the square, inside the area that Android's round crop keeps.
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#F2F3ED" d="M0 0h100v100H0z"/><g transform="translate(19 19) scale(.62)">${bean}</g></svg>`;

mkdirSync('static/app-icons', { recursive: true });
writeFileSync('static/app-icons/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${bean}</svg>`);

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
	const page = await browser.newPage({ viewport: { width: size, height: size } });
	await page.setContent(`<style>body{margin:0}svg{display:block}</style>${square}`);
	await page.screenshot({ path: `static/app-icons/${name}.png` });
}
await browser.close();
```

`tests/offline.e2e.ts`

```ts
import { expect, test } from '@playwright/test';

test('opens without a network', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); // every file is stored now
	await context.setOffline(true);
	await page.goto('/');
	await expect(page.getByRole('heading').first()).toBeVisible();
});
```

## Done when

- [x] `npm run check` shows 0 errors and 0 warnings.
- [x] `npm run test:e2e` passes.
- [x] After `npm run build` and `npm run preview`, Chrome offers to install the app from the address bar.
- [x] With "Offline" ticked in DevTools, a reload still shows the page.
