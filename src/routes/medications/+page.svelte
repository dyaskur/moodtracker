<script lang="ts">
	import { Capacitor } from '@capacitor/core';
	import { newId, type Med } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { joinMeds, sameMeds } from '#lib/join-meds.ts';
	import { plan } from '#lib/meds.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, saveMeds, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	const current = $derived(store.meds.filter((m) => !m.until));
	const stopped = $derived(store.meds.filter((m) => m.until));

	// Only remembered here: another device asks once more.
	const DIFFERENT = 'different-meds';
	let different = $state<string[]>((localStorage.getItem(DIFFERENT) ?? '').split('\n'));
	const pairOf = ([a, b]: [Med, Med]) => `${a.id}|${b.id}`;
	const same = $derived(sameMeds(store.meds).find((pair) => !different.includes(pairOf(pair)))); // one question at a time
	let pair = $state.raw<[Med, Med]>();
	let joining = $state(false);
	let working = $state(false);
	let failed = $state(false);
	function keepBoth() {
		different.push(pairOf(same!));
		localStorage.setItem(DIFFERENT, different.join('\n'));
	}
	async function join() {
		working = true;
		failed = false;
		try {
			await joinMeds(pair![0].id, pair![1].id);
			joining = false;
		} catch (error) { console.error(error); failed = true; }
		finally { working = false; }
	}

	const empty = { id: '', name: '', dose: '', perDay: 1, from: '' };
	let draft = $state(empty); // what the sheet shows; without an id it is a new one
	let open = $state(false);
	let from: HTMLInputElement;
	const used = $derived([...entries.values()].some((e) => e.meds?.[draft.id]));

	function edit(med?: Med) {
		draft = { ...empty, ...med };
		open = true;
	}
	const change = (id: string, fields: Partial<Med>) => saveMeds(store.meds.map((m) => (m.id === id ? { ...m, ...fields } : m)));

	function save(event: SubmitEvent) {
		event.preventDefault();
		const fields = { name: draft.name.trim(), dose: draft.dose.trim(), perDay: draft.perDay, from: draft.from || undefined };
		if (draft.id) change(draft.id, fields);
		else saveMeds([...store.meds, { ...fields, id: newId(), order: 0 }]); // saveMeds sets the order
		open = false;
	}
	function clearStart() {
		from.value = draft.from = '';
		from.setCustomValidity(''); // makes Safari check the field again, or it takes it for a half-typed date and won't save
	}
	function stop() {
		change(draft.id, { until: store.today });
		open = false;
	}
	const startAgain = (med: Med) => change(med.id, { until: undefined, pauses: [...(med.pauses ?? []), { from: med.until!, until: store.today }] });
	function remove() {
		saveMeds(store.meds.filter((m) => m.id !== draft.id));
		open = false;
	}
</script>

{#snippet about(med: Med)}
	<img src="/icons/pill.svg" alt="" />
	<div><b>{med.name}</b><small>{plan(med.dose, med.perDay)}</small></div>
{/snippet}

<main>
	<Header back>{t('Medications')}</Header>

	{#if same}
		<section class="card same">
			<h2>{t('Are these the same?')}</h2>
			{#each same as med (med.id)}<div class="med">{@render about(med)}</div>{/each}
			<p>{t('A medication that was added on two devices is in the list twice.')}</p>
			<button class="soft" onclick={() => { pair = same; failed = false; joining = true; }}>{t('Join them')}</button>
			<button class="quiet" onclick={keepBoth}>{t('They are different')}</button>
		</section>
	{/if}
	{#if current.length}
		<section class="card">
			{#each current as med (med.id)}
				<button class="med" onclick={() => edit(med)}>{@render about(med)}<Glyph name="right" /></button>
			{/each}
		</section>
	{:else}
		<p class="empty">{t('Add what you take, then tick off each dose on the day.')}</p>
	{/if}
	<button class="soft" onclick={() => edit()}>{t('+ Add medication')}</button>

	{#if Capacitor.getPlatform() === 'android'}<a class="soft" href="/notifications">{t('Medication reminders')}</a>{/if}
	{#if stopped.length}
		<h2>{t('Stopped')}</h2>
		<section class="card">
			{#each stopped as med (med.id)}
				<div class="med">{@render about(med)}<button class="text" onclick={() => startAgain(med)}>{t('Start again')}</button></div>
			{/each}
		</section>
	{/if}
</main>

<Sheet bind:open title={t(draft.id ? 'Edit medication' : 'Add medication')}>
	<form onsubmit={save}>
		<label>{t('Name')} <input class="field" bind:value={draft.name} required pattern=".*\S.*" autocomplete="off" autocapitalize="words" /></label>
		<label>
			{t('Dose')} <input class="field" bind:value={draft.dose} placeholder={t('e.g. 300 mg')} autocomplete="off" />
			{#if used}{t('Days you already logged keep the old dose.')}{/if}
		</label>
		<fieldset>
			<legend>{t('How often')}</legend>
			<div class="segments">
				{#each [t('As needed'), t('{n} a day', { n: 1 }), '2', '3', '4'] as text, perDay (perDay)}
					<label><input class="visually-hidden" type="radio" name="often" bind:group={draft.perDay} value={perDay} aria-label={perDay > 1 ? t('{n} a day', { n: perDay }) : text} /><b>{text}</b></label>
				{/each}
			</div>
		</fieldset>
		<label for="from">{t('Started (optional)')}</label>
		<div class="field">
			<input id="from" type="date" min="1900-01-01" bind:this={from} bind:value={draft.from} class={{ unset: !draft.from }} />
			{#if draft.from}<button type="button" class="clear" aria-label={t('Clear the start date')} onclick={clearStart}><Glyph name="close" /></button>{/if}
		</div>
		<button class="primary">{t('Save')}</button>
		{#if draft.id}
			<button type="button" class="quiet" onclick={used ? stop : remove}>{t(used ? 'Stop' : 'Delete')}</button>
		{/if}
	</form>
</Sheet>

<Sheet bind:open={joining} title={t('Join these medications?')}>
	<p>{t('{name} stays in the list once, with the doses of every past day from both.', { name: pair?.[0].name ?? '' })}</p>
	<p>{t('On a day that has both, a dose you ticked in both counts once. This cannot be undone.')}</p>
	<button class="primary" disabled={working || store.restoring} onclick={join}>{t(working ? 'One moment…' : 'Join them')}</button>
	<button class="quiet" disabled={working} onclick={() => (joining = false)}>{t('Cancel')}</button>
	{#if failed}<p role="alert">{t("They couldn't be joined. Nothing was changed.")}</p>{/if}
</Sheet>

<style>
	.same h2 { margin: 8px 0 4px; }
	.same p { margin: 8px 0 0; color: var(--muted); font-size: 0.81rem; }
	main { padding: env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom)); }
	h2 { margin: 22px 0 0 4px; font-size: 0.94rem; font-weight: 650; }
	.card { padding: 8px 16px; }
	button.med { width: 100%; padding: 0; border: 0; background: none; color: var(--muted); text-align: start; }
	button.med b { color: var(--text); }

	label { display: grid; gap: 6px; }
	label, legend { padding: 0; color: var(--muted); font-size: 0.81rem; }
	label[for], legend { margin-bottom: 6px; }
	form > label:not([for]), fieldset, div.field { margin-bottom: 14px; }
	.field { width: 100%; color: var(--text); font-size: 1rem; } /* below 16 px, iPhones zoom in when a field is tapped */
	div.field { padding-right: 0; }
	.field input { flex: 1; }
	.unset { color: var(--muted); }

	fieldset { min-width: 0; margin-inline: 0; padding: 0; border: 0; }
	.segments { grid-template-columns: 1.6fr 1.3fr 1fr 1fr 1fr; }
</style>
