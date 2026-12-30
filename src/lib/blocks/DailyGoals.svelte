<script lang="ts">
	import { androidAlerts } from '#lib/notifications.ts';
	import { changeGoal, scheduled, toggleGoal } from '#lib/daily-goals.ts';
	import { clock } from '#lib/dates.ts';
	import { newId, type Block, type DailyGoal } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	let { block, date }: { block: Block; date: string } = $props();
	const today = $derived(date === store.today);
	const goals = $derived(scheduled(block, date));
	const done = $derived(entries.get(date)?.dailyGoals ?? []);
	const count = $derived(goals.filter(({ id }) => done.includes(id)).length);
	let open = $state(false);
	let removing = $state(false);
	let editing = $state<string>();
	let name = $state('');
	let emoji = $state('');
	let daily = $state(true);
	let remind = $state(false);
	let time = $state('');

	function edit(goal?: DailyGoal) {
		editing = goal?.id;
		name = goal?.name ?? '';
		emoji = goal?.emoji ?? '🌱';
		daily = !goal?.once;
		remind = !!goal?.reminder;
		time = goal?.reminder ?? '09:00';
		removing = false;
		open = true;
	}

	function save() {
		if (!today || !name.trim()) return; // midnight passed: the draft stays, to copy
		changeGoal(date, editing ?? newId(), { name: name.trim(), emoji: emoji.trim() || '🌱', daily, reminder: remind ? time : undefined });
		open = false;
	}

	function remove(id: string) {
		if (!today) return;
		if (done.includes(id)) toggleGoal(date, id);
		changeGoal(date, id);
		open = false;
	}
</script>

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		{#if today}<button class="text" onclick={() => edit()}>{t('+ Add goal')}</button>{/if}
	</div>
	{#each goals as goal (goal.id)}
		<div class="med">
			<span class="emoji" aria-hidden="true">{goal.emoji}</span>
			<div>
				{#if today}<button class="name" aria-label={t('Edit goal {name}', { name: goal.name })} onclick={() => edit(goal)}><b>{goal.name}</b> <Glyph name="pencil" size={13} /></button>
				{:else}<b>{goal.name}</b>{/if}
				<small>{goal.once ? t('Today only') : t('Every day')}{goal.reminder ? ' · ' + clock(goal.reminder) : ''}</small>
			</div>
			<button class="check" aria-label={goal.name} aria-pressed={done.includes(goal.id)} onclick={() => toggleGoal(date, goal.id)}>
				<i><Glyph name="tick" /></i>
			</button>
		</div>
	{:else}
		<p>{today ? t('What would feel good today?') : t('No goals for this day.')}</p>
	{/each}
	{#if goals.length}<p aria-live="polite">{t('{n} of {total} completed', { n: count, total: goals.length })}</p>{/if}
</section>

<Sheet bind:open title={t(editing ? 'Edit goal' : 'New goal')}>
	{#if !today}<p role="alert">{t('This day is over, so its goals can no longer change. Copy what you need and open today.')}</p>{/if}
	{#if removing && editing}
		<p>{t('Remove this goal from today onward?')} {t('Previous days will stay the same.')}</p>
		<button class="primary" disabled={!today} onclick={() => editing && remove(editing)}>{t('Remove')}</button>
		<button class="soft" onclick={() => removing = false}>{t('Cancel')}</button>
	{:else}
		<form onsubmit={(event) => { event.preventDefault(); save(); }}>
			<label>{t('Name')}<span class="field"><input required maxlength="100" bind:value={name} /></span></label>
			<div class="choices">
				<label class="field"><input aria-label={t('Emoji')} maxlength="12" bind:value={emoji} /></label>
				{#each ['🌱', '💧', '👟', '📖', '🍃', '☀️'] as icon}
					<button type="button" class="text" aria-pressed={emoji === icon} onclick={() => emoji = icon}>{icon}</button>
				{/each}
			</div>
			<div class="choices">
				<button type="button" class="soft" aria-pressed={!daily} onclick={() => daily = false}>{t('Today only')}</button>
				<button type="button" class="soft" aria-pressed={daily} onclick={() => daily = true}>{t('Every day')}</button>
			</div>
			<label><input type="checkbox" bind:checked={remind} /> {t(androidAlerts ? 'Reminder time' : 'In-app reminder')}</label>
			{#if remind}
				<label class="field"><input type="time" required aria-label={t('Reminder time')} bind:value={time} /></label>
				{#if androidAlerts}<a href="/notifications">{t('Enable Daily Goals in notification settings for background reminders.')}</a>{:else}<small>{t('Reminders appear while the app is open.')}</small>{/if}
			{/if}
			<button class="primary" disabled={!today || !name.trim()}>{t('Save')}</button>
			{#if editing}<button type="button" class="text" onclick={() => removing = true}>{t('Remove')}</button>{/if}
		</form>
	{/if}
</Sheet>

<style>
	p, small { color: var(--muted); }
	p { margin: 10px 0 0; font-size: 0.81rem; }
	.med div { min-width: 0; overflow-wrap: anywhere; }
	.emoji { width: 36px; font-size: 1.35rem; }
	.name, .check { border: 0; background: none; padding: 0; display: flex; align-items: center; gap: 6px; text-align: left; }
	.name :global(svg) { color: var(--muted); flex-shrink: 0; }
	.check { justify-content: center; width: 44px; height: 44px; margin-right: -5px; }
	i { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; border: 2px solid var(--faint); color: transparent; }
	.check[aria-pressed='true'] i { border-color: var(--accent-strong); background: var(--accent-strong); color: var(--on-accent); }
	form { display: grid; gap: 12px; }
	.field input { width: 100%; min-width: 0; }
	.choices { display: flex; flex-wrap: wrap; gap: 4px; }
	.choices label { width: 56px; }
	.choices button { flex: 1; min-width: 36px; margin: 0; border-radius: 12px; }
	.choices .text { font-size: 1.3rem; }
	.choices [aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--accent-strong); }
</style>
