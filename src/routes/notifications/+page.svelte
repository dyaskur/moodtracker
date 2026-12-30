<script lang="ts">
	import { onMount } from 'svelte';
	import Header from '#lib/Header.svelte';
	import { weekdays } from '#lib/dates.ts';
	import { Alerts, androidAlerts, validTimes, type Access } from '#lib/notifications.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	const n = $derived(settings.notifications);
	const meds = $derived(store.meds.filter(m => !m.until && m.perDay > 0));
	const categories = { meds: 'Medication reminders', goals: 'Daily Goals', mood: 'Mood check-in', journal: 'Journal reminder', weekly: 'Weekly mood summary' } as const;
	let access = $state<Access>();
	let error = $state(false);

	async function refresh() {
		if (!androidAlerts || document.hidden) return;
		try { access = await Alerts.status(); error = false; } catch { error = true; }
	}
	async function allow() {
		try { access = await Alerts.allow(); error = false; } catch { error = true; }
	}
	function open(screen: string) {
		Alerts.open({ screen }).catch(() => error = true);
	}
	onMount(() => { void refresh(); });
</script>

<svelte:document onvisibilitychange={refresh} />
<main>
	<Header back>{t('Notifications')}</Header>
	{#if androidAlerts}
		<section class="card">
			<p>{t('On this phone and paired watches. Open and unlock MoodTracker to import notification actions.')}</p>
			{#if error}<p role="alert">{t('Could not open notification settings.')}</p>{/if}
			{#if access && !access.enabled}
				<button class="primary" onclick={allow}>{t('Allow notifications')}</button>
			{/if}
			{#if access && !access.exact}
				<p>{t('Android may delay reminders without precise alarm access.')}</p>
				<button class="text" onclick={() => open('alarms')}>{t('Alarms & reminders')}</button>
			{/if}
			{#if access?.restricted}<p>{t('Battery restrictions may delay alerts. Check app battery settings.')}</p>{/if}
			{#each access?.blocked ?? [] as kind}
				{#if Object.hasOwn(categories, kind)}<p>{t('Blocked by Android')} · {t(categories[kind as keyof typeof categories])}</p>{/if}
			{/each}
			<button class="text" onclick={() => open('notifications')}>{t('Android notification settings')}</button>
		</section>
		<section class="card">
			<label>{t('Medication reminders')}<input type="checkbox" role="switch" bind:checked={n.meds} /></label>
			{#if n.meds}
				<p>{t('Set a time for each scheduled dose. Do not rely on these alerts alone for critical medication.')}</p>
				{#each meds as med (med.id)}
					{const times = $derived(n.doses[med.id])}
					<label>{t('Medication {n}', { n: med.order + 1 })} · {med.name}<input type="checkbox" role="switch" checked={Array.isArray(times)}
						onchange={e => { if (e.currentTarget.checked) n.doses[med.id] = Array(med.perDay).fill(''); else delete n.doses[med.id]; }} /></label>
					{#if Array.isArray(times)}
						{#each { length: med.perDay } as _, i}
							<label>{t('Dose {n} of {of}', { n: i + 1, of: med.perDay })}
								<input type="time" value={times[i] ?? ''} onchange={e => {
									n.doses[med.id] = Array.from({ length: med.perDay }, (_, j) => i === j ? e.currentTarget.value : times[j] ?? '');
								}} /></label>
						{/each}
						{#if !validTimes(times, med.perDay)}<p role="status">{t('Reminders paused. Enter all times in increasing order.')}</p>{/if}
					{/if}
				{/each}
				<a href="/medications">{t('Medications')} →</a>
				<p>{t('Snoozed alerts expire at midnight.')}</p>
				<label>{t('Snooze')}<select bind:value={n.snooze}>
					{#each [5, 10, 15, 30, 60] as minutes}<option value={minutes}>{minutes} min</option>{/each}
				</select></label>
			{/if}
		</section>
		<section class="card">
			<label>{t('Daily Goals')}<input type="checkbox" role="switch" bind:checked={n.goals} /></label>
			{#if n.goals}<a href="/entry#block-dailyGoals">{t('Set reminder times in Daily Goals')} →</a>{/if}
			{#each ['mood', 'journal', 'weekly'] as key}
				{const kind = $derived(key as 'mood' | 'journal' | 'weekly')}
				{const field = $derived(`${kind}Time` as const)}
				<label>{t(categories[kind])}<input type="checkbox" role="switch" bind:checked={n[kind]} /></label>
				{#if n[kind]}
					{#if kind === 'weekly'}
						<label>{t('Day of week')}<select bind:value={n.weekday}>
							{#each weekdays(0) as day, i}<option value={i}>{day}</option>{/each}
						</select></label>
					{/if}
					<label>{t('Reminder time')}<input type="time" required value={n[field]} onchange={e => {
						if (e.currentTarget.value) n[field] = e.currentTarget.value;
						else e.currentTarget.value = n[field];
					}} /></label>
				{/if}
			{/each}
		</section>
		<section class="card">
			<label>{t('Show private details')}<input type="checkbox" role="switch" bind:checked={n.details} /></label>
			<p>{t('Show medication names, doses, goal names and weekly counts on alerts. Anyone with access to alerts may respond, even with an app PIN.')}</p>
		</section>
	{:else}
		<p>{t('Available in the Android app.')}</p>
	{/if}
</main>

<style>
	main { padding: env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom)); }
	.card { padding: 8px 16px; }
	label { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 50px; overflow-wrap: anywhere; }
	p, a { font-size: 0.88rem; line-height: 1.45; margin: 8px 0; color: var(--muted); }
	a, .text { display: block; color: var(--accent-text); padding: 10px 0; }
	select, input[type=time] { border: 0; border-radius: 12px; padding: 10px; color: inherit; background: var(--inset); font: inherit; }
</style>
