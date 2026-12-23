<script lang="ts">
	import type { Entry } from '#lib/db.ts';
	import Boxes from '#lib/report/Boxes.svelte';
	import { bestAndWorst } from '#lib/stats.ts';
	import { number, t, type Text } from '#lib/text.ts';
	let { days }: { days: Entry[] } = $props();

	const { best, worst } = $derived(bestAndWorst(days));
</script>

{#snippet half(title: Text, list: typeof best)}
	{#if list.length}
		<p>{@html t(title)}</p>
		<Boxes {list}>
			{#snippet children({ average })}
				{const mood = $derived(Math.round(average))}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="11" fill="var(--mood-{mood})" />
					<path d="M12 6l1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1L6 10.3l4.2-.5z" fill={mood > 3 ? 'var(--ink)' : '#fff'} />
				</svg>
				{number(average, 1)} <span class="visually-hidden">{t('average mood')}</span>
			{/snippet}
		</Boxes>
	{/if}
{/snippet}

<section class="card">
	<div class="title"><h2>{t('Best & Worst')}</h2></div>
	{@render half('When you were feeling <b>good</b>…', best)}
	{@render half('When you were feeling <b>bad</b>…', worst)}
	{#if !best.length && !worst.length}<p class="hint">{t('No icon goes with better or worse days yet. Each one needs 3 rated days.')}</p>{/if}
</section>

<style>
	p:not(.hint) { margin: 12px 0 0; font-size: 0.875rem; }
	p :global(b) { color: var(--accent-text); }
	svg { width: 15px; }
</style>
