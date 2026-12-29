<script lang="ts">
	import { due } from './daily-goals.ts';
	import { toKey } from './dates.ts';
	import { lock } from './lock.svelte.ts';
	import { entries, store } from './store.svelte.ts';
	import { t } from './text.ts';

	let now = $state(new Date());
	let visible = $state(!document.hidden);
	const shown = new Map<string, string>();
	const block = $derived(store.blocks.find((b) => b.kind === 'dailyGoals'));
	const pending = $derived(block && toKey(now) === store.today && visible && !lock.on && !store.restoring && !store.reloadRequired
		? due(block, store.today, now.toTimeString().slice(0, 5), entries.get(store.today)?.dailyGoals ?? []) : []);
	let reminders = $state<string[]>([]);

	function refresh() {
		now = new Date();
		visible = !document.hidden;
	}

	$effect(() => {
		const timer = setInterval(refresh, 30_000);
		return () => clearInterval(timer);
	});

	$effect(() => {
		const fresh = pending.filter((goal) => {
			const key = 'daily-reminder-' + goal.id;
			const stamp = store.today + goal.reminder;
			if (shown.get(key) === stamp) return false;
			shown.set(key, stamp);
			try {
				if (sessionStorage.getItem(key) === stamp) return false;
				sessionStorage.setItem(key, stamp);
			} catch { /* in-memory reminders still work */ }
			return true;
		});
		if (fresh.length) reminders = fresh.map((goal) => goal.id);
	});

	$effect(() => {
		if (!reminders.length) return;
		let left = 15;
		const timer = setInterval(() => {
			if (document.querySelector('dialog[open]')) return; // an open sheet covers the reminder, so it waits
			if (!--left) reminders = [];
		}, 1000);
		return () => clearInterval(timer);
	});
	const names = $derived(pending.filter((goal) => reminders.includes(goal.id)).map((goal) => goal.emoji + ' ' + goal.name));
</script>

<svelte:document onvisibilitychange={refresh} />
{#if names.length}
	<aside role="status">
		<a href="/entry#block-dailyGoals" onclick={() => reminders = []}>{t('Goal reminder')} · {names.join(', ')}</a>
		<button class="text" onclick={() => reminders = []}>{t('Done')}</button>
	</aside>
{/if}

<style>
	aside { position: fixed; z-index: 4; top: calc(12px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: min(92%, 480px); display: flex; align-items: center; gap: 12px; border-radius: 16px; padding: 8px 16px; background: var(--card); box-shadow: 0 3px 20px #0003; }
	a { flex: 1; color: inherit; overflow-wrap: anywhere; max-height: 25vh; overflow: auto; }
</style>
