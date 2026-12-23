<script lang="ts">
	import { toKey } from '#lib/dates.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { store } from '#lib/store.svelte.ts';
	/** Months are 'YYYY-MM'. Put this inside a Sheet, so it starts at the shown year each time. */
	let { month, onpick }: { month: string; onpick: (month: string) => void } = $props();

	const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	const thisMonth = $derived(store.today.slice(0, 7));
	let year = $derived(Number(month.slice(0, 4)));
</script>

<div class="year">
	<button aria-label="Previous year" onclick={() => year--}><Glyph name="left" /></button>
	{year}
	<button aria-label="Next year" disabled={year >= Number(thisMonth.slice(0, 4))} onclick={() => year++}><Glyph name="right" /></button>
</div>
<div class="months">
	{#each NAMES as name, i (name)}
		{const key = $derived(toKey(new Date(year, i)).slice(0, 7))}
		<button aria-current={key === month ? 'date' : undefined} disabled={key > thisMonth} onclick={() => onpick(key)}>{name}</button>
	{/each}
</div>
<button class="now" onclick={() => onpick(thisMonth)}>This month</button>

<style>
	button { min-height: 44px; padding: 0; border: 0; border-radius: 12px; background: none; }
	button:disabled { opacity: 0.35; cursor: default; }
	.year { display: flex; justify-content: center; align-items: center; gap: 12px; font-weight: 650; }
	.year button { display: grid; place-items: center; width: 44px; color: var(--muted); }
	.months { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 8px 0 14px; }
	[aria-current], .now { background: var(--soft); color: var(--soft-text); font-weight: 600; }
	.now { width: 100%; }
</style>
