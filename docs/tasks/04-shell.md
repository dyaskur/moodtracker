# 04 App shell and quick log

After this task the app has its four tabs and the centre bean. Tapping the bean asks "How was your day?", and picking a face saves today's mood and opens today's entry.

![Quick log over the calendar](../ref/mock-quick.png)

## How it behaves

- If today has no mood yet, the bean opens the question. If it has one, the bean opens today's entry straight away.
- The page behind is blurred and can't be tapped or reached with the keyboard. The tab bar stays clear.
- Escape, a tap outside, a second tap on the bean, or changing tabs closes the question.
- `/?log` opens the question directly. Tasks 17 and 18 use it.
- The bean in the bar always smiles. After a bad day, a crying bean on every screen would be unkind.

## Files

`src/routes/+layout.svelte`

```svelte
<script lang="ts">
	import '../app.css';
	import { settings } from '#lib/settings.svelte.ts';
	import { load, refreshToday, store } from '#lib/store.svelte.ts';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();

	$effect(() => { document.documentElement.dataset.theme = settings.theme; });
	$effect(() => {
		const timer = setInterval(refreshToday, 60_000); // the app can stay open past midnight
		return () => clearInterval(timer);
	});
</script>

<svelte:document onvisibilitychange={refreshToday} />

{#if store.saveFailed}<p class="banner" role="alert">Your last change wasn't saved. Free some space on this device, then try again.</p>{/if}

{#await load() then}
	{@render children()}
{:catch}
	<p class="banner" role="alert">Your journal can't be opened. If this is a private window, open the app in a normal one.</p>
{/await}

<style>
	.banner { position: sticky; top: 0; z-index: 3; margin: 0; padding: calc(12px + env(safe-area-inset-top)) 16px 12px; background: var(--irritable-3); color: #fff; font-size: 0.9rem; }
</style>
```

It loads everything before showing a page, moves to the new day when the app comes back to the front, and shows one banner if a save ever fails.

`src/routes/(tabs)/+layout.svelte`

```svelte
<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import TabBar from '#lib/TabBar.svelte';
	import { entries, store } from '#lib/store.svelte.ts';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();

	// '/?log' opens the question at once. The welcome screen and the app icon's menu use it.
	let logging = $state(page.url.searchParams.has('log') && !entries.get(store.today)?.mood);
	onNavigate(() => { logging = false; });
</script>

<main inert={logging}>{@render children()}</main>
<TabBar bind:open={logging} />

<style>
	main { padding: env(safe-area-inset-top) 16px calc(112px + env(safe-area-inset-bottom)); }
</style>
```

`src/lib/TabBar.svelte`

```svelte
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Bean from '#lib/Bean.svelte';
	import type { Mood } from '#lib/db.ts';
	import { entries, saveEntry, store } from '#lib/store.svelte.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();
	const today = $derived(`/entry?date=${store.today}`);
	const words = { 5: 'great', 4: 'good', 3: 'okay', 2: 'bad', 1: 'awful' };

	const pick = (mood: Mood) => {
		saveEntry(store.today, (e) => { e.mood = mood; });
		goto(today);
	};
</script>

{#snippet tab(href: string, label: string, icon: string)}
	<a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			{#if icon === 'calendar'}<path class="out" d="M7 2v3M17 2v3" /><rect x="3" y="4" width="18" height="17" rx="4" /><path class="cut" d="M7.5 11h.01M12 11h.01M16.5 11h.01M7.5 15.5h.01M12 15.5h.01" />
			{:else if icon === 'report'}<rect x="3" y="12" width="4.6" height="9" rx="1.6" /><rect x="9.7" y="4" width="4.6" height="17" rx="1.6" /><rect x="16.4" y="9" width="4.6" height="12" rx="1.6" />
			{:else if icon === 'journal'}<path d="M5 5a3 3 0 0 1 3-3h11v20H8a3 3 0 0 1-3-3z" /><path class="cut" d="M9 8h6M9 12h6" />
			{:else}<circle cx="12" cy="7.5" r="4.5" /><path d="M3 21a9 7.5 0 0 1 18 0z" />{/if}
		</svg>
		{label}
	</a>
{/snippet}

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') open = false; }} />

{#if open}
	<button class="veil" aria-label="Close" onclick={() => (open = false)}></button>
	<div class="pop" role="dialog" aria-label="How was your day?">
		<h2>How was your day?</h2>
		<div class="beans">
			{#each [5, 4, 3, 2, 1] as const as mood (mood)}
				<button aria-label={words[mood]} onclick={() => pick(mood)}><Bean {mood} /></button>
			{/each}
		</div>
	</div>
{/if}

<nav>
	<div class="bar"></div>
	{@render tab('/', 'Calendar', 'calendar')}
	{@render tab('/report', 'Report', 'report')}
	<button class="log" aria-label="Log today" aria-expanded={open} onclick={() => (entries.get(store.today)?.mood ? goto(today) : (open = !open))}><Bean mood={4} /></button>
	{@render tab('/journal', 'Journal', 'journal')}
	{@render tab('/settings', 'Settings', 'settings')}
</nav>

<style>
	nav, .pop { position: fixed; inset: auto 0 0; z-index: 2; max-width: 480px; margin: 0 auto; }
	nav { display: grid; grid-template-columns: repeat(5, 1fr); height: calc(78px + env(safe-area-inset-bottom)); padding: 0 6px; }
	.bar { position: absolute; inset: 0; background: var(--card); mask: radial-gradient(circle 41px at 50% 4px, #0000 40px, #000 41px); }
	a { --tab: light-dark(#b9bdb4, #707070); position: relative; display: grid; justify-items: center; align-content: start; gap: 3px; padding-top: 10px; color: var(--muted); font-size: 0.66rem; font-weight: 550; text-decoration: none; }
	a svg { width: 25px; height: 25px; fill: var(--tab); }
	.out { stroke: var(--tab); stroke-width: 2.6; stroke-linecap: round; }
	.cut { fill: none; stroke: var(--card); stroke-width: 2.2; stroke-linecap: round; }
	[aria-current] { --tab: var(--accent); color: var(--accent-text); }
	button { padding: 0; border: 0; background: none; }
	.log { position: relative; justify-self: center; align-self: start; width: 64px; margin-top: -28px; filter: drop-shadow(0 3px 6px #0002); }
	.veil { position: fixed; inset: 0; z-index: 1; background: color-mix(in srgb, var(--bg) 45%, #0000); backdrop-filter: blur(7px); animation: fade 0.15s; }
	.pop { inset: auto 38px calc(126px + env(safe-area-inset-bottom)); max-width: 340px; padding: 18px 16px 20px; border-radius: 22px; background: var(--card); box-shadow: 0 10px 34px #0002; text-align: center; animation: rise 0.18s ease-out; }
	.pop::after { content: ''; position: absolute; left: 50%; bottom: -9px; width: 20px; height: 20px; border-radius: 3px; background: var(--card); transform: translateX(-50%) rotate(45deg); }
	h2 { margin: 0 0 14px; font-size: 1rem; font-weight: 600; }
	.beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
	@keyframes fade { from { opacity: 0; } }
	@keyframes rise { from { opacity: 0; transform: translateY(12px) scale(0.96); } }
</style>
```

Then:

1. Delete `src/routes/+page.svelte`, and add a page with only a `Header` for each of `(tabs)/+page.svelte`, `(tabs)/report/+page.svelte`, `(tabs)/journal/+page.svelte` and `(tabs)/settings/+page.svelte`.
2. Add `src/routes/entry/+page.svelte` that shows the `date` from the address, so the quick log has somewhere to go.
3. Replace the offline test with this one.

`tests/offline.e2e.ts`

```ts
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
```

## Done when

- [x] The open and closed states match the pictures in light and dark.
- [x] Picking "good" opens today's entry. Going back shows the calendar with the question closed, and the next tap on the bean goes straight to the entry.
- [x] With the question open, the Tab key never reaches the page behind it.
- [x] `npm test` passes, so every tab opens without a network.
