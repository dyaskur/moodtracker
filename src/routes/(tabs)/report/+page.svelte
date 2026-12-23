<script module lang="ts">
	// Kept while the app is open, so a visit to another tab comes back to the same report.
	let annual = $state(false);
	let chosen = $state<string>(); // 'YYYY-MM'; missing = the current month, also when a new one starts
</script>

<script lang="ts">
	import { tick } from 'svelte';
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
	import { t } from '#lib/text.ts';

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

	let printing = false; // whether the print screen came
	let cantPrint = $state(false);
	async function print() {
		sharing = false;
		cantPrint = false;
		await tick(); // or the sheet would be on the paper
		printing = false;
		window.print();
		setTimeout(() => { cantPrint = !printing; }, 1000); // iPhones before iOS 27.3 do nothing in a Home Screen app, and give no error
	}
	function show(next: string) {
		choosing = false;
		chosen = next < thisMonth ? next : undefined;
	}
</script>

<svelte:window onbeforeprint={() => {
	printing = true;
	cantPrint = false; // Safari can ask for permission first, which takes longer than a second
	document.body.style.setProperty('--column', `${document.querySelector('main')!.clientWidth - 32}`); // without the padding of the page
}} />

<div class="no-print">
<Header>
	{t('Report')}
	{#snippet right()}
		{#if !annual && days.length}<button class="share" aria-label={t('Share this month')} onclick={() => (sharing = true)}><Glyph name="share" size={22} /></button>{/if}
	{/snippet}
</Header>

{#if cantPrint}<p class="hint" role="alert">{t("The print screen didn't open. On an iPhone, the app on your Home Screen can print from iOS 27.3 on.")}</p>{/if}
<div class="tabs">
	<button aria-pressed={!annual} onclick={() => (annual = false)}>{t('Monthly')}</button>
	<button aria-pressed={annual} onclick={() => (annual = true)}>{t('Annual')}</button>
</div>
<button bind:this={when} class="when" onclick={() => (choosing = true)}>{annual ? year : monthName(`${month}-01`)} <Glyph name="down" size={16} /></button>
</div>
<h1>Moodtracker <span>{annual ? year : monthName(`${month}-01`)}, {t(days.length === 1 ? '{n} logged day' : '{n} logged days', { n: days.length })}</span></h1>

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
	<p class="empty">{t(annual ? 'Nothing logged this year.' : 'Nothing logged this month.')}</p>
{/if}

<Sheet bind:open={choosing} title={t(annual ? 'Go to year' : 'Go to month')}>
	{#if annual}
		<div class="years">
			{#each years as y (y)}<button aria-current={y === year ? 'date' : undefined} onclick={() => show(y + month.slice(4))}>{y}</button>{/each}
		</div>
	{:else}
		<MonthPicker {month} onpick={show} />
	{/if}
</Sheet>

<Sheet bind:open={sharing} title={monthName(`${month}-01`)}><ShareMonth {month} />
	<button class="quiet" onclick={print}>{t('Print the report or save it as PDF')}</button>
</Sheet>

<style>
	button { min-height: 44px; padding: 0; border: 0; background: none; }
	.share { display: grid; place-items: center end; width: 44px; color: var(--muted); }
	.when { display: flex; justify-content: center; align-items: center; gap: 4px; width: 100%; margin-bottom: -8px; font-size: 0.97rem; font-weight: 600; }
	.when :global(svg) { color: var(--muted); }
	h1 { display: none; margin: 0; font-size: 1.25rem; }
	h1 span { color: var(--muted); font-size: 0.94rem; font-weight: 500; }
	/* Two columns on the paper. The charts were drawn for the width of the screen, so a column keeps that width and the page is made smaller. */
	@media print {
		h1 { display: block; margin-bottom: 12px; column-span: all; }
		:global(body) { --both: calc(2 * var(--column, 448) + 12); width: calc(var(--both) * 1px); max-width: none; zoom: calc(690 / var(--both)); }
		:global(main) { columns: 2; column-gap: 12px; }
	}
	.years { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
	.years button { border-radius: 12px; }
	.years [aria-current] { background: var(--soft); color: var(--soft-text); font-weight: 600; }
</style>
