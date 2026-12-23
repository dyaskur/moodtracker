<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { sleepMinutes } from '#lib/stats.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const sleep = $derived(entries.get(date)?.sleep); // [] = didn't sleep, missing = not logged
	const total = $derived(sleepMinutes(sleep ?? []));

	/** The times of the last night logged before this day, because most nights are alike. */
	function lastNight() {
		const day = [...entries.keys()].filter((d) => d < date && entries.get(d)!.sleep?.length).sort().at(-1);
		return day ? { ...entries.get(day)!.sleep![0] } : { start: '23:00', end: '07:00' };
	}

	const add = () => saveEntry(date, (e) => {
		e.sleep = e.sleep?.length ? [...e.sleep, { start: '13:00', end: '13:30' }] : [lastNight()];
	});
	const remove = (i: number) => saveEntry(date, (e) => {
		e.sleep?.splice(i, 1);
		if (!e.sleep?.length) delete e.sleep;
	});

	/** An emptied field keeps its time. While someone is typing, a half-filled field is 'badInput', and leaving it brings the time back. */
	function edit(input: HTMLInputElement, i: number, edge: 'start' | 'end') {
		if (input.value) saveEntry(date, (e) => { e.sleep![i][edge] = input.value; });
		else if (!input.validity.badInput) input.value = sleep![i][edge];
	}
</script>

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		{#if !sleep}<button class="text" onclick={() => saveEntry(date, (e) => { e.sleep = []; })}>Didn't sleep</button>{/if}
		<button class="plus" aria-label={sleep?.length ? 'Add a nap' : 'Add sleep'} onclick={add}><Glyph name="plus" size={24} /></button>
	</div>
	<small>Last night and any naps</small>

	{#if sleep}
		<p class="total">
			{Math.floor(total / 60)}<span>h</span> {total % 60}<span>m</span>
			{#if !sleep.length}<button class="clear" aria-label="Clear" onclick={() => remove(0)}><Glyph name="close" /></button>{/if}
		</p>
		{#each sleep as period, i (i)}
			{const hours = $derived(sleepMinutes([period]) / 60)}
			<div class="field">
				{#each ['start', 'end'] as const as edge (edge)}
					{#if edge === 'end'}–{/if}
					<input
						type="time" aria-label={edge === 'start' ? 'Fell asleep' : 'Woke up'} value={period[edge]}
						oninput={(e) => edit(e.currentTarget, i, edge)}
						onblur={(e) => (e.currentTarget.value ||= period[edge])}
					/>
				{/each}
				<button class="clear" aria-label="Remove" onclick={() => remove(i)}><Glyph name="close" /></button>
			</div>
			{#if hours > 16}<p class="hint" role="status">That's {Math.round(hours)} hours. Check the times.</p>{/if}
		{/each}
	{/if}
</section>

<style>
	small { color: var(--muted); font-size: 0.81rem; }
	.total { position: relative; margin: 6px 0 10px; font-size: 1.69rem; font-weight: 700; line-height: 1.2; text-align: center; }
	.total:last-child { margin-bottom: 0; }
	.total span { margin-left: 2px; color: var(--muted); font-size: 0.94rem; font-weight: 550; }
	.total .clear { position: absolute; top: -4px; right: 0; }
	.field { gap: 6px; padding-right: 0; }
	.field + .field, .hint + .field { margin-top: 8px; }
	.field .clear { margin-left: auto; }
	input { min-height: 44px; padding: 0; border: 0; background: none; appearance: none; font-variant-numeric: tabular-nums; text-align: center; }
	@media (pointer: coarse) { input::-webkit-calendar-picker-indicator { display: none; } } /* phones open their time wheel on a tap */
</style>
