<script lang="ts">
	import { registerPlugin } from '@capacitor/core';
	import { untrack } from 'svelte';
	import { lock } from './lock.svelte.ts';
	import { settings } from './settings.svelte.ts';
	import { store } from './store.svelte.ts';
	import { importAction, parseAction, watchState } from './wear.ts';

	const bridge = registerPlugin<{
		publish(options: { state: string }): Promise<void>;
		pending(): Promise<{ actions: { uri: string; payload: string }[] }>;
		acknowledge(options: { uri: string }): Promise<void>;
	}>('WearBridge');

	let visible = $state(!document.hidden);
	const ready = $derived(visible && settings.welcomed && !lock.on && !store.restoring && !store.reloadRequired && !store.saveFailed);
	const snapshot = $derived(JSON.stringify(watchState()));
	let published = '';
	let running = false;
	let again = false;

	async function publish() {
		const state = snapshot;
		if (state === published) return;
		await bridge.publish({ state });
		published = state;
	}

	async function sync() {
		if (!ready || settings.wearChannel === null) return;
		if (running) { again = true; return; }
		running = true;
		try {
			await publish();
			if (!ready) return;
			// Also after turning it off: those actions belong to no channel, so they are only removed.
			const { actions } = await bridge.pending();
			for (const { uri, payload } of actions) {
				if (!ready || settings.wearChannel === null) return;
				const action = parseAction(payload);
				if (action && !await importAction(action)) return;
				if (!ready || settings.wearChannel === null) return;
				await publish();
				await bridge.acknowledge({ uri });
			}
		} catch {
			// Play services can be unavailable. Leave unacknowledged items queued for the next pass.
		} finally {
			running = false;
			if (again) { again = false; void sync(); }
		}
	}

	$effect(() => {
		if (!ready || settings.wearChannel === null) return;
		void snapshot;
		untrack(() => { void sync(); });
		if (!settings.wearChannel) return;
		const timer = setInterval(sync, 15000);
		return () => clearInterval(timer);
	});
</script>

<svelte:document onvisibilitychange={() => { visible = !document.hidden; }} />
