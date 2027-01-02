<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { App } from '@capacitor/app';
	import { goto } from '$app/navigation';
	import Bean from './Bean.svelte';
	import Sheet from './Sheet.svelte';
	import { scheduled } from './daily-goals.ts';
	import { MOODS, type Mood } from './db.ts';
	import { longDate } from './dates.ts';
	import { lock } from './lock.svelte.ts';
	import { settings } from './settings.svelte.ts';
	import { entries, refreshToday, saveEntry, store } from './store.svelte.ts';
	import { t } from './text.ts';
	import { hasHomeWidget, HomeWidget } from './home-widget.ts';
	import { parseWidgetGoalAction, readWidgetPalette, showsMood, widgetMood, widgetRoute, widgetSnapshot, type WidgetGoalAction } from './widget.ts';

	let pending = $state<Mood>();
	let destination = $state('');
	let visible = $state(!document.hidden);
	const current = $derived(entries.get(store.today)?.mood);
	const ready = $derived(settings.welcomed && !lock.on && !store.restoring && !store.reloadRequired);
	const canImport = $derived(ready && !store.saveFailed);

	// Runs again when today's mood, daily goals, 28-day history, mood theme, app colour, or privacy choice changes.
	const palette = $derived(readWidgetPalette(settings.theme, settings.colour));
	const snapshot = $derived(widgetSnapshot(store.today, entries, store.blocks, showsMood(settings), settings.beans, palette));
	const snapshotKey = $derived(JSON.stringify(snapshot));

	let syncing = false;
	let again = false;
	let lastSent = '';

	async function applyGoalAction(action: WidgetGoalAction) {
		if (!canImport) return false;
		const block = store.blocks.find((b) => b.kind === 'dailyGoals');
		if (!block || block.hidden || !scheduled(block, action.date).some((g) => g.id === action.id)) return true;
		const seqKey = `widget-goal-seq:${action.date}:${action.id}`;
		if (Number(localStorage.getItem(seqKey)) >= action.seq) return true;
		const saved = await saveEntry(action.date, (entry) => {
			const done = new Set(entry.dailyGoals);
			if (action.done) done.add(action.id);
			else done.delete(action.id);
			if (done.size) entry.dailyGoals = [...done];
			else delete entry.dailyGoals;
		});
		if (saved) localStorage.setItem(seqKey, String(action.seq));
		return saved;
	}

	async function syncWidgets() {
		if (!hasHomeWidget) return;
		if (syncing) { again = true; return; }
		syncing = true;
		try {
			if (canImport) {
				const { actions } = await HomeWidget.pending();
				for (const raw of actions ?? []) {
					if (!canImport) return;
					const action = parseWidgetGoalAction(raw);
					if (action && !await applyGoalAction(action)) return;
					const key = typeof (raw as { key?: unknown })?.key === 'string' ? (raw as { key: string }).key : action?.key;
					if (key) await HomeWidget.ack({ key, seq: action?.seq });
				}
			}
			const fresh = widgetSnapshot(store.today, entries, store.blocks, showsMood(settings), settings.beans, readWidgetPalette(settings.theme, settings.colour));
			const serialized = JSON.stringify(fresh);
			if (serialized !== lastSent) {
				await HomeWidget.sync(fresh);
				lastSent = serialized;
			}
		} catch (error) {
			console.error(error);
		} finally {
			syncing = false;
			if (again) { again = false; void syncWidgets(); }
		}
	}

	$effect(() => {
		if (!hasHomeWidget) return;
		void snapshotKey;
		void canImport;
		if (visible) lastSent = '';
		untrack(() => { void syncWidgets(); });
	});

	$effect(() => {
		if (ready && destination) {
			void goto(destination);
			destination = '';
		}
	});

	onMount(() => {
		let closed = false;
		let received = false;
		function handle(url: string) {
			if (closed) return;
			const mood = widgetMood(url);
			if (mood) {
				received = true;
				refreshToday();
				pending = mood;
				return;
			}
			const route = widgetRoute(url);
			if (route) {
				received = true;
				refreshToday();
				destination = route;
			}
		}
		const urlListener = App.addListener('appUrlOpen', ({ url }) => handle(url));
		const widgetListener = hasHomeWidget
			? HomeWidget.addListener('pendingChanged', () => { if (!closed) void syncWidgets(); })
			: undefined;
		void App.getLaunchUrl().then((launch) => {
			if (!received && launch) handle(launch.url);
		});
		return () => {
			closed = true;
			void urlListener.then((h) => h.remove());
			void widgetListener?.then((h) => h.remove());
		};
	});

	async function confirm() {
		if (!ready || !pending) return;
		const mood = pending;
		pending = undefined;
		if (await saveEntry(store.today, (entry) => { entry.mood = mood; })) await goto('/entry');
	}
</script>

<svelte:document onvisibilitychange={() => { visible = !document.hidden; }} />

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
