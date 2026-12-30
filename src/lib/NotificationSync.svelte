<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { App } from '@capacitor/app';
	import { goto } from '$app/navigation';
	import { lock } from './lock.svelte.ts';
	import { Alerts, applyResponse, reminderPlan } from './notifications.ts';
	import { settings } from './settings.svelte.ts';
	import { store } from './store.svelte.ts';
	import { t } from './text.ts';

	const ready = $derived(settings.welcomed && !lock.on && !store.restoring && !store.reloadRequired && !store.saveFailed);
	const plan = $derived(JSON.stringify(reminderPlan()));
	let failed = $state(false);
	let visible = $state(!document.hidden);
	let destination = $state('');
	let running = false;
	let again = false;
	let sent = '';

	async function sync() {
		if (!ready) return;
		if (running) { again = true; return; }
		running = true;
		try {
			const { actions } = await Alerts.pending();
			for (const action of actions) {
				if (!ready || !visible || !await applyResponse(action)) return;
				await Alerts.ack({ key: action.key });
			}
			if (!ready) return;
			const current = plan;
			if (sent !== current) {
				await Alerts.configure({ plan: current });
				sent = current;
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
		if (!ready) return;
		void plan;
		if (visible) sent = '';
		untrack(() => { void sync(); });
		if (visible && settings.notifications.meds) {
			const timer = setInterval(sync, 10000);
			return () => clearInterval(timer);
		}
	});

	onMount(() => {
		let received = false;
		function open(url: string) {
			const match = /^moodtracker:\/\/reminder\/(meds|goals|mood|journal|weekly)\/(\d{4}-\d\d-\d\d)$/.exec(url);
			if (!match) return;
			received = true;
			const [, kind, date] = match;
			const hash = kind === 'goals' ? '#block-dailyGoals' : kind === 'meds' ? '#block-meds' : kind === 'journal' ? '#block-note' : '';
			destination = kind === 'weekly' ? '/report?weekly=1' : '/entry?date=' + date + hash;
		}
		const listener = App.addListener('appUrlOpen', ({ url }) => open(url));
		void App.getLaunchUrl().then(launch => { if (!received && launch) open(launch.url); });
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
