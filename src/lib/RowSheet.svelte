<script lang="ts">
	import { COLOURS, newId, type Row, type Scale } from '#lib/db.ts';
	import { SCALES } from '#lib/levels.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, saveBlocks, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	/** The name of a row in Highs & lows. Without an id it is a new one. */
	let { open = $bindable(false), id }: { open?: boolean; id?: string } = $props();

	const saved = $derived(store.scales.find((row) => row.id === id)?.name ?? '');
	let name = $derived(open ? saved : '');
	const ours = $derived(id && id in SCALES ? t(SCALES[id as Scale].label) : undefined);
	const only = $derived(store.scales.every((row) => row.hidden || row.id === id) && !store.scales.find((row) => row.id === id)?.hidden); // the block needs one row
	const used = $derived(!!id && [...entries.values()].some((day) => day.scales[id] !== undefined));

	function change(to: (rows: Row[]) => Row[]) {
		saveBlocks(store.blocks.map((b) => (b.kind === 'scales' ? { ...b, rows: to(b.rows ?? []) } : b)));
		open = false;
	}
	function save(event: SubmitEvent) {
		event.preventDefault();
		const text = name.trim();
		change((rows) => {
			if (!id) return [...rows, { id: newId(), name: text, colour: COLOURS.find((colour) => !rows.some((row) => row.colour === colour)) ?? COLOURS[rows.length % COLOURS.length] }];
			if (!ours) return rows.map((row) => (row.id === id ? { ...row, name: text } : row));
			const others = rows.filter((row) => row.id !== id);
			return text === ours ? others : [...others, { id, name: text }]; // under its own name it follows the language again
		});
	}
</script>

<Sheet bind:open title={t(id ? 'Rename row' : 'New row')}>
	<form onsubmit={save}>
		<label>{t('Name')} <input class="field" bind:value={name} placeholder={ours ?? t('e.g. Energy')} required pattern=".*\S.*" maxlength="40" autocomplete="off" /></label>
		<button class="primary">{t('Save')}</button>
		{#if ours && saved !== ours}<button type="button" class="quiet" onclick={() => change((rows) => rows.filter((row) => row.id !== id))}>{t("Back to '{name}'", { name: ours })}</button>{/if}
		{#if id && !ours && !used && !only}<button type="button" class="quiet" onclick={() => change((rows) => rows.filter((row) => row.id !== id))}>{t('Delete')}</button>{/if}
	</form>
</Sheet>

<style>
	label { display: grid; gap: 6px; margin-bottom: 14px; color: var(--muted); font-size: 0.81rem; }
	.field { width: 100%; color: var(--text); font-size: 1rem; } /* below 16 px, iPhones zoom in when a field is tapped */
</style>
