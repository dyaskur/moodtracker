<script module lang="ts">
	// Kept while the app is open, so a visit to another tab comes back to the same report.
	let annual = $state(false);
	let chosen = $state<string>(); // 'YYYY-MM'; missing = the current month, also when a new one starts
</script>

<script lang="ts">
	import { daysOf, monthName } from '#lib/dates.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import MonthPicker from '#lib/MonthPicker.svelte';
	import DailyChart from '#lib/report/DailyChart.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, store } from '#lib/store.svelte.ts';

	const thisMonth = $derived(store.today.slice(0, 7));
	const month = $derived(chosen ?? thisMonth);
	const days = $derived(daysOf(month).flatMap((day) => entries.get(day) ?? []));

	let choosing = $state(false);
	function show(next: string) {
		choosing = false;
		chosen = next === thisMonth ? undefined : next;
	}
</script>

<Header>Report</Header>

<div class="tabs">
	<button aria-pressed={!annual} onclick={() => (annual = false)}>Monthly</button>
	<button aria-pressed={annual} onclick={() => (annual = true)}>Annual</button>
</div>
<button class="when" onclick={() => (choosing = true)}>{monthName(`${month}-01`)} <Glyph name="down" size={16} /></button>

{#if days.length}
	<DailyChart {month} {days} />
{:else}
	<p class="empty">Nothing logged this month.</p>
{/if}

<Sheet bind:open={choosing} title="Go to month"><MonthPicker {month} onpick={show} /></Sheet>

<style>
	button { min-height: 44px; padding: 0; border: 0; background: none; }
	.tabs { display: grid; grid-template-columns: 1fr 1fr; }
	.tabs button { position: relative; color: var(--muted); font-size: 0.906rem; }
	.tabs [aria-pressed='true'] { color: var(--accent-text); font-weight: 650; }
	.tabs [aria-pressed='true']::after { content: ''; position: absolute; inset: auto 30% 2px; height: 2.5px; border-radius: 2px; background: var(--accent); }
	.when { display: flex; justify-content: center; align-items: center; gap: 4px; width: 100%; margin-bottom: -8px; font-size: 0.97rem; font-weight: 600; }
	.when :global(svg) { color: var(--muted); }
</style>
