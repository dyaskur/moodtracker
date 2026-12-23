<script lang="ts">
	import type { Entry } from '#lib/db.ts';
	import Boxes from '#lib/report/Boxes.svelte';
	import { bestAndWorst } from '#lib/stats.ts';
	let { days }: { days: Entry[] } = $props();

	const { best, worst } = $derived(bestAndWorst(days));
</script>

{#snippet half(feeling: string, list: typeof best)}
	{#if list.length}
		<p>When you were feeling <b>{feeling}</b>…</p>
		<Boxes {list}>
			{#snippet children({ average })}
				{const mood = $derived(Math.round(average))}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="11" fill="var(--mood-{mood})" />
					<path d="M12 6l1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1L6 10.3l4.2-.5z" fill={mood > 3 ? 'var(--ink)' : '#fff'} />
				</svg>
				{average.toFixed(1)} <span class="visually-hidden">average mood</span>
			{/snippet}
		</Boxes>
	{/if}
{/snippet}

<section class="card">
	<div class="title"><h2>Best & Worst</h2></div>
	{@render half('good', best)}
	{@render half('bad', worst)}
	{#if !best.length && !worst.length}<p class="hint">No icon goes with better or worse days yet. Each one needs 3 rated days.</p>{/if}
</section>

<style>
	p:not(.hint) { margin: 12px 0 0; font-size: 0.875rem; }
	b { color: var(--accent-text); }
	svg { width: 15px; }
</style>
