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
	import BestWorst from '#lib/report/BestWorst.svelte';
	import DailyChart from '#lib/report/DailyChart.svelte';
	import DeepDive from '#lib/report/DeepDive.svelte';
	import Frequent from '#lib/report/Frequent.svelte';
	import MoodBar from '#lib/report/MoodBar.svelte';
	import MoodFlow from '#lib/report/MoodFlow.svelte';
	import SleepAnalysis from '#lib/report/SleepAnalysis.svelte';
	import YearInBeans from '#lib/report/YearInBeans.svelte';
	import ShareMonth from '#lib/ShareMonth.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { average } from '#lib/stats.ts';
	import { entries, store } from '#lib/store.svelte.ts';

	const thisMonth = $derived(store.today.slice(0, 7));
	const month = $derived(chosen ?? thisMonth);
	const year = $derived(month.slice(0, 4));
	const months = $derived(Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`));
	const years = $derived([...new Set([...entries.keys(), store.today].map((day) => day.slice(0, 4)))].sort().reverse());

	const logged = (month: string) => daysOf(month).flatMap((day) => entries.get(day) ?? []);
	const days = $derived(annual ? months.flatMap(logged) : logged(month));
	const flow = $derived(
		annual
			? months.map((month) => {
					const name = monthName(`${month}-01`);
					return { name, tick: name[0], mood: average(logged(month).flatMap(({ mood }) => mood ?? [])) }; // NaN without a rated day, which counts as none
				})
			: daysOf(month).map((day, i) => ({ name: `${i + 1}`, tick: i % 5 ? '' : `${i + 1}`, mood: entries.get(day)?.mood }))
	);

	let when: HTMLButtonElement;
	let choosing = $state(false);
	let sharing = $state(false);
	function show(next: string) {
		choosing = false;
		chosen = next < thisMonth ? next : undefined;
	}
</script>

<Header>
	Report
	{#snippet right()}
		{#if !annual && days.length}<button class="share" aria-label="Share this month" onclick={() => (sharing = true)}><Glyph name="share" size={22} /></button>{/if}
	{/snippet}
</Header>

<div class="tabs">
	<button aria-pressed={!annual} onclick={() => (annual = false)}>Monthly</button>
	<button aria-pressed={annual} onclick={() => (annual = true)}>Annual</button>
</div>
<button bind:this={when} class="when" onclick={() => (choosing = true)}>{annual ? year : monthName(`${month}-01`)} <Glyph name="down" size={16} /></button>

{#if days.length}
	{#if annual}
		<YearInBeans {months} onpick={(month) => { show(month); annual = false; when.focus(); scrollTo(0, 0); }} />
	{:else}
		<DailyChart {month} {days} />
		<SleepAnalysis {month} {days} />
	{/if}
	<MoodFlow points={flow} unit={annual ? 'months' : 'days'} />
	<MoodBar {days} />
	<Frequent {days} />
	<BestWorst {days} />
	<DeepDive {days} />
{:else}
	<p class="empty">Nothing logged this {annual ? 'year' : 'month'}.</p>
{/if}

<Sheet bind:open={choosing} title="Go to {annual ? 'year' : 'month'}">
	{#if annual}
		<div class="years">
			{#each years as y (y)}<button aria-current={y === year ? 'date' : undefined} onclick={() => show(y + month.slice(4))}>{y}</button>{/each}
		</div>
	{:else}
		<MonthPicker {month} onpick={show} />
	{/if}
</Sheet>

<Sheet bind:open={sharing} title={monthName(`${month}-01`)}><ShareMonth {month} /></Sheet>

<style>
	button { min-height: 44px; padding: 0; border: 0; background: none; }
	.share { display: grid; place-items: center end; width: 44px; color: var(--muted); }
	.when { display: flex; justify-content: center; align-items: center; gap: 4px; width: 100%; margin-bottom: -8px; font-size: 0.97rem; font-weight: 600; }
	.when :global(svg) { color: var(--muted); }
	.years { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
	.years button { border-radius: 12px; }
	.years [aria-current] { background: var(--soft); color: var(--soft-text); font-weight: 600; }
</style>
