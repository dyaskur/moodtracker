<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import { ACTIVITIES, exerciseMinutes } from '#lib/exercise.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { duration } from '#lib/stats.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import { named, t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';
	let { block, date }: { block: Block; date: string } = $props();

	const list = $derived(entries.get(date)?.exercise ?? []);
	let picking = $state(false);

	/** Starts with the minutes of the last time before this day, because most runs are alike. */
	function add(name: string) {
		const last = [...entries.values()].filter((e) => e.date < date).sort((a, b) => (a.date < b.date ? 1 : -1)).flatMap((e) => e.exercise ?? []).find((e) => e.name === name);
		saveEntry(date, (e) => { (e.exercise ??= []).push({ name, minutes: last?.minutes ?? 30 }); });
		picking = false;
	}
	let removed = -Infinity;
	function remove(i: number) {
		if (performance.now() - removed < 500) return; // the second tap of a double tap: the next row has moved under the finger
		removed = performance.now();
		saveEntry(date, (e) => {
			e.exercise?.splice(i, 1);
			if (!e.exercise?.length) delete e.exercise;
		});
	}
	let before = 0; // the minutes when the field got the focus
	/** Saves at every key, because the app can be closed at any moment. */
	function edit(input: HTMLInputElement, i: number) {
		if (input.value && input.validity.valid) saveEntry(date, (e) => { e.exercise![i].minutes = input.valueAsNumber; });
	}
	/** Leaving a number that can't be right brings the one from before back, or 5000 would stay as the 500 it was on the way. */
	function leave(input: HTMLInputElement, i: number) {
		if (list[i].minutes !== before && !(input.value && input.validity.valid)) saveEntry(date, (e) => { e.exercise![i].minutes = before; });
		input.value = `${list[i].minutes}`;
	}
</script>

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		{#if list.length > 1}<small>{t('{time} in total', { time: duration(exerciseMinutes(list)) })}</small>{/if}
		<button class="plus" aria-label={t('Add exercise')} onclick={() => (picking = true)}><Glyph name="plus" size={24} /></button>
	</div>
	{#each list as { name, minutes }, i (i)}
		<div class="med">
			<img src="/icons/{ACTIVITIES[name] ?? ACTIVITIES.Other}.svg" alt="" />
			<div><b>{named(name)}</b></div>
			<label class="field">
				<input type="number" inputmode="numeric" min="1" max="1440" aria-label={t('Minutes of {name}', { name: named(name) })} value={minutes} oninput={(e) => edit(e.currentTarget, i)} onfocus={() => (before = minutes)} onblur={(e) => leave(e.currentTarget, i)} /> {t('min')}
			</label>
			<button class="clear" aria-label={t('Remove {name}', { name: named(name) })} onclick={() => remove(i)}><Glyph name="close" /></button>
		</div>
	{/each}
</section>

<Sheet bind:open={picking} title={t('What did you do?')}>
	<div class="tiles">{#each Object.entries(ACTIVITIES) as [name, image] (name)}<Tile {image} label={named(name)} on pressed={null} onclick={() => add(name)} />{/each}</div>
</Sheet>

<style>
	small { margin-right: 4px; color: var(--muted); font-size: 0.81rem; }
	.med:first-of-type { margin-top: 10px; }
	.med:last-child { margin-bottom: -4px; }
	.med { flex-wrap: wrap; gap: 0 8px; } /* the minutes go below a name that is too long to sit next to them */
	.med > div { flex: 1 1 auto; max-width: calc(100% - 44px); overflow-wrap: anywhere; }
	.field { gap: 4px; margin: 3px 0 3px auto; color: var(--muted); font-size: 0.875rem; }
	input { width: 3.2ch; box-sizing: content-box; color: var(--text); font-size: 1rem; font-variant-numeric: tabular-nums; text-align: right; appearance: textfield; }
	input::-webkit-inner-spin-button { display: none; }
	.clear { margin-right: -12px; }
</style>
