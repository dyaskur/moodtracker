<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { App } from '@capacitor/app';
	import { goto } from '$app/navigation';
	import { lock } from './lock.svelte.ts';
	import { Alerts, applyResponse, reducedPlan, reminderPlan } from './notifications.ts';
	import { settings } from './settings.svelte.ts';
	import { store } from './store.svelte.ts';
	import { t } from './text.ts';

	const open = $derived(settings.welcomed && !lock.on && !store.restoring && !store.reloadRequired);
	const ready = $derived(open && !store.saveFailed);
	const plan = $derived(JSON.stringify(reminderPlan()));
	let failed = $state(false);
	let visible = $state(!document.hidden);
	let destination = $state('');
	let running = false;
	let again = false;
	let sent = '';
	let last = '';

	async function sync() {
		if (!open) return;
		if (running) { again = true; return; }
		running = true;
		if (ready) last ||= plan; // importing an answer can be the first save that fails
		try {
			const { actions } = ready ? await Alerts.pending() : { actions: [] };
			for (const action of actions) {
				if (!ready || !visible || !await applyResponse(action)) return;
				await Alerts.ack({ key: action.key });
			}
			if (!open || (!ready && !last)) return;
			const current = ready ? plan : JSON.stringify(reducedPlan(JSON.parse(last), JSON.parse(plan)));
			if (sent !== current) {
				await Alerts.configure({ plan: current });
				sent = last = current;
			}
			failed = false;
		} catch {
			failed = true;
		} finally {
			running = false;
			if (again) { again = false; void sync(); }
		}
	}

	$effect(() => {
		if (!open) return;
		void plan;
		if (visible) sent = '';
		untrack(() => { void sync(); });
		if (ready && visible && settings.notifications.meds) {
			const timer = setInterval(sync, 10000);
			return () => clearInterval(timer);
		}
	});

	onMount(() => {
		let received = false;
		function follow(url: string) {
			const match = /^moodtracker:\/\/reminder\/(meds|goals|mood|journal|weekly)\/(\d{4}-\d\d-\d\d)$/.exec(url);
			if (!match) return;
			received = true;
			const [, kind, date] = match;
			const hash = kind === 'goals' ? '#block-dailyGoals' : kind === 'meds' ? '#block-meds' : kind === 'journal' ? '#block-note' : '';
			destination = kind === 'weekly' ? '/report?weekly=1' : '/entry?date=' + date + hash;
		}
		const listener = App.addListener('appUrlOpen', ({ url }) => follow(url));
		void App.getLaunchUrl().then(launch => { if (!received && launch) follow(launch.url); });
		return () => { void listener.then(handle => handle.remove()); };
	});
	$effect(() => {
		if (ready && destination) {
			void goto(destination);
			destination = '';
		}
	});
</script>

<svelte:document onvisibilitychange={() => { visible = !document.hidden; }} />
{#if failed && ready}<p role="alert">{t('Could not update reminders. Reopen MoodTracker to retry.')}</p>{/if}
