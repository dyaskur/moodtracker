<script lang="ts">
	import { newId, type Med } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { plan } from '#lib/meds.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, saveMeds, store } from '#lib/store.svelte.ts';

	const current = $derived(store.meds.filter((m) => !m.until));
	const stopped = $derived(store.meds.filter((m) => m.until));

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
	<Header back>Medications</Header>

	{#if current.length}
		<section class="card">
			{#each current as med (med.id)}
				<button class="med" onclick={() => edit(med)}>{@render about(med)}<Glyph name="right" /></button>
			{/each}
		</section>
	{:else}
		<p class="empty">Add what you take, then tick off each dose on the day.</p>
	{/if}
	<button class="soft" onclick={() => edit()}>+ Add medication</button>

	{#if stopped.length}
		<h2>Stopped</h2>
		<section class="card">
			{#each stopped as med (med.id)}
				<div class="med">{@render about(med)}<button class="text" onclick={() => startAgain(med)}>Start again</button></div>
			{/each}
		</section>
	{/if}
</main>

<Sheet bind:open title={draft.id ? 'Edit medication' : 'Add medication'}>
	<form onsubmit={save}>
		<label>Name <input class="field" bind:value={draft.name} required pattern=".*\S.*" autocomplete="off" autocapitalize="words" /></label>
		<label>
			Dose <input class="field" bind:value={draft.dose} placeholder="e.g. 300 mg" autocomplete="off" />
			{#if used}Days you already logged keep the old dose.{/if}
		</label>
		<fieldset>
			<legend>How often</legend>
			<div>
				{#each ['As needed', '1 a day', '2', '3', '4'] as text, perDay (perDay)}
					<label><input class="visually-hidden" type="radio" bind:group={draft.perDay} value={perDay} aria-label={perDay > 1 ? `${text} a day` : text} /><b>{text}</b></label>
				{/each}
			</div>
		</fieldset>
		<label for="from">Started (optional)</label>
		<div class="field">
			<input id="from" type="date" bind:this={from} bind:value={draft.from} class={{ unset: !draft.from }} />
			{#if draft.from}<button type="button" class="clear" aria-label="Clear the start date" onclick={clearStart}><Glyph name="close" /></button>{/if}
		</div>
		<button class="primary">Save</button>
		{#if draft.id}
			<button type="button" class="quiet" onclick={used ? stop : remove}>{used ? 'Stop' : 'Delete'}</button>
		{/if}
	</form>
</Sheet>

<style>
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
	fieldset div { display: grid; grid-template-columns: 1.6fr 1.3fr 1fr 1fr 1fr; padding: 3px; border-radius: 10px; background: var(--tile); }
	fieldset label { position: relative; cursor: pointer; }
	fieldset b { display: grid; place-items: center; min-height: 38px; border-radius: 8px; font-weight: 550; }
	:checked + b { background: var(--card); color: var(--text); box-shadow: 0 1px 3px #0002; }
	:focus-visible + b { outline: 2px solid var(--accent-text); }
</style>
