<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import '../app.css';
	import GoalReminders from '#lib/GoalReminders.svelte';
	import InstallSheet from '#lib/InstallSheet.svelte';
	import { Capacitor } from '@capacitor/core';
	import AppLogin from '#lib/AppLogin.svelte';
	import WidgetCheckin from '#lib/WidgetCheckin.svelte';
	import WearSync from '#lib/WearSync.svelte';
	import NotificationSync from '#lib/NotificationSync.svelte';
	import Lock from '#lib/Lock.svelte';
	import { applyColour, toHex } from '#lib/colours.ts';
	import { checkLock } from '#lib/lock.svelte.ts';
	import Restoring from '#lib/Restoring.svelte';
	import { initializePreferences, settings } from '#lib/settings.svelte.ts';
	import { cloudAvailable, startSync } from '#lib/sync.ts';
	import { changeEverything, entries, load, refreshToday, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();

	/** At the start, every minute, and when the app goes to the background or comes back. */
	function look() {
		refreshToday();
		checkLock();
	}
	look();

	/** A new person first sees /welcome, and nobody else does: its button would hide symptoms they have chosen. */
	async function start() {
		await initializePreferences();
		await load();
		if (entries.size || store.meds.length) settings.welcomed = true;
		// A fresh device returns from Google here before it has connected its journal.
		if (cloudAvailable && page.url.pathname === '/settings' && ['connected', 'login_failed'].includes(page.url.searchParams.get('sync') ?? '')) return;
		const welcome = page.url.pathname === '/welcome';
		if (settings.welcomed === welcome) await goto(welcome ? '/' : '/welcome', { replace: true });
	}

	// Asks the browser to keep the days when the device runs low on space. Chrome decides by itself, more often yes for an installed app, so ask at every start.
	const logged = $derived(entries.size > 0);
	$effect(() => { if (logged) navigator.storage?.persist(); });

	const dark = new MediaQuery('prefers-color-scheme: dark');
	$effect(() => { document.documentElement.lang = settings.language; });
	$effect(() => {
		document.documentElement.dataset.theme = settings.theme;
		document.documentElement.dataset.beans = settings.beans;
		applyColour(settings.colour);
		void dark.current; // the page changes its colour by itself, and the phone's status bar has to follow
		document.querySelector<HTMLMetaElement>('[name=theme-color]')!.content = toHex(getComputedStyle(document.body).backgroundColor);
	});
	$effect(() => {
		const timer = setInterval(look, 60_000); // the app can stay open past midnight
		return () => clearInterval(timer);
	});
	const startup = start();
	onMount(() => {
		let closed = false;
		let stop = () => {};
		void startup.then(() => { if (!closed) stop = startSync(); }).catch(() => {});
		return () => { closed = true; stop(); };
	});
</script>

<svelte:document onvisibilitychange={look} />

{#if store.planConflict}
	<p class="banner" role="alert">{t('Another window restored your safety plan. Copy any unsaved text, then reload this window. The restored plan has not been overwritten.')}</p>
{:else if store.saveFailed}
	<p class="banner" role="alert">{t("Your last change wasn't saved. Free some space on this device, then try again.")}
		{#if store.reloadRequired}<button onclick={() => changeEverything(async () => {}, false).catch(console.error)}>{t('Reload')}</button>{/if}
	</p>
{:else if store.reloadRequired}
	<p class="banner" role="alert">{t('Your journal changed, but this screen could not refresh. Reload before editing.')}
		<button onclick={() => changeEverything(async () => {}, false).catch(console.error)}>{t('Reload')}</button>
	</p>
{/if}

{#await startup then}
	<fieldset class="editing" disabled={store.restoring || store.reloadRequired} aria-busy={store.restoring}>
		{@render children()}
	</fieldset>
	<GoalReminders />
	{#if Capacitor.getPlatform() === "android"}<WearSync /><NotificationSync />{/if}
	{#if Capacitor.isNativePlatform()}<WidgetCheckin />{#if cloudAvailable}<AppLogin />{/if}{:else}<InstallSheet />{/if}
	<Lock />
	<Restoring />
{:catch}
	<p class="banner" role="alert">{t("Your journal can't be opened. If this is a private window, open the app in a normal one.")}</p>
{/await}

<style>
	.editing { display: contents; }
	.banner { position: sticky; top: 0; z-index: 3; margin: 0; padding: calc(12px + env(safe-area-inset-top)) 16px 12px; background: var(--irritable-3); color: #fff; font-size: 0.9rem; }
</style>
