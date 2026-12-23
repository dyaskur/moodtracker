<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import '../app.css';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries, load, refreshToday, store } from '#lib/store.svelte.ts';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();

	/** A new person first sees /welcome, and nobody else does: its button would hide symptoms they have chosen. */
	async function start() {
		await load();
		if (entries.size) settings.welcomed = true;
		const welcome = page.url.pathname === '/welcome';
		if (settings.welcomed === welcome) await goto(welcome ? '/' : '/welcome', { replace: true });
	}

	const dark = new MediaQuery('prefers-color-scheme: dark');
	$effect(() => {
		document.documentElement.dataset.theme = settings.theme;
		void dark.current; // the page changes its colour by itself, and the phone's status bar has to follow
		document.querySelector<HTMLMetaElement>('[name=theme-color]')!.content = getComputedStyle(document.body).backgroundColor;
	});
	$effect(() => {
		const timer = setInterval(refreshToday, 60_000); // the app can stay open past midnight
		return () => clearInterval(timer);
	});
</script>

<svelte:document onvisibilitychange={refreshToday} />

{#if store.saveFailed}<p class="banner" role="alert">Your last change wasn't saved. Free some space on this device, then try again.</p>{/if}

{#await start() then}
	{@render children()}
{:catch}
	<p class="banner" role="alert">Your journal can't be opened. If this is a private window, open the app in a normal one.</p>
{/await}

<style>
	.banner { position: sticky; top: 0; z-index: 3; margin: 0; padding: calc(12px + env(safe-area-inset-top)) 16px 12px; background: var(--irritable-3); color: #fff; font-size: 0.9rem; }
</style>
