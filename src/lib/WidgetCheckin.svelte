<script lang="ts">
	import { onMount } from 'svelte';
	import { App } from '@capacitor/app';
	import { goto } from '$app/navigation';
	import Bean from './Bean.svelte';
	import Sheet from './Sheet.svelte';
	import { MOODS, type Mood } from './db.ts';
	import { longDate } from './dates.ts';
	import { lock } from './lock.svelte.ts';
	import { settings } from './settings.svelte.ts';
	import { entries, refreshToday, saveEntry, store } from './store.svelte.ts';
	import { t } from './text.ts';
	import { hasHomeWidget, HomeWidget } from './home-widget.ts';
	import { showsMood, widgetMood, widgetState } from './widget.ts';

	let pending = $state<Mood>();
	const current = $derived(entries.get(store.today)?.mood);
	const ready = $derived(settings.welcomed && !lock.on && !store.restoring && !store.reloadRequired);

	// Runs again when today's mood, the day or the choice changes, also after a sync or a restore.
	const shown = $derived(widgetState(store.today, current, showsMood(settings)));
	$effect(() => { if (hasHomeWidget) HomeWidget.show(shown).catch(console.error); });

	onMount(() => {
		let closed = false;
		let received = false;
		function show(url: string) {
			const mood = widgetMood(url);
			if (!closed && mood) {
				received = true;
				refreshToday();
				pending = mood;
			}
		}
		const listener = App.addListener('appUrlOpen', ({ url }) => show(url));
		void App.getLaunchUrl().then((launch) => {
			if (!received && launch) show(launch.url);
		});
		return () => {
			closed = true;
			void listener.then((handle) => handle.remove());
		};
	});

	async function confirm() {
		if (!ready || !pending) return;
		const mood = pending;
		pending = undefined;
		if (await saveEntry(store.today, (entry) => { entry.mood = mood; })) await goto('/entry');
	}
</script>

{#if ready && pending}
	<Sheet bind:open={() => true, (open) => { if (!open) pending = undefined; }} title={longDate(store.today)}>
		<div class="face"><Bean mood={pending} /></div>
		<p>{current && current !== pending
			? t('Change your mood from {before} to {after}?', { before: t(MOODS[current]), after: t(MOODS[pending]) })
			: t('Save your mood as {mood}?', { mood: t(MOODS[pending]) })}</p>
		<button class="primary" onclick={confirm}>{t('Save')}</button>
		<button class="quiet" onclick={() => pending = undefined}>{t('Cancel')}</button>
	</Sheet>
{/if}

<style>
	.face { width: 76px; margin: 0 auto 16px; }
</style>
