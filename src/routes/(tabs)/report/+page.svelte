<script module lang="ts">
	// Kept while the app is open, so a visit to another tab comes back to the same report.
	let view = $state<'month' | 'range' | 'year'>('month');
	let chosen = $state<string>(); // 'YYYY-MM'; missing = the current month, also when a new one starts
	let range = $state<{ last: number } | { from: string; to: string }>({ last: 30 }); // 'last' moves along with today
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	$effect(() => {
		if (page.url.searchParams.get('weekly') === '1') {
			view = 'range';
			range = { last: 7 };
		}
	});
	import { addDays, dayCount, daysBetween, daysOf, monthName, namesOf, rangeName, shortMonth, split, ticks } from '#lib/dates.ts';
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
	import Streak from '#lib/report/Streak.svelte';
	import YearInBeans from '#lib/report/YearInBeans.svelte';
	import ShareMonth from '#lib/ShareMonth.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import { average } from '#lib/stats.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	const thisMonth = $derived(store.today.slice(0, 7));
	const month = $derived(chosen ?? thisMonth);
	const year = $derived(month.slice(0, 4));
	const months = $derived(Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`));
	const years = $derived([...new Set([...entries.keys(), store.today].map((day) => day.slice(0, 4)))].sort().reverse());

	const dates = $derived.by(() => {
		if (view === 'year') return months.flatMap(daysOf);
		if (view === 'month') return daysOf(month);
		return 'last' in range ? daysBetween(addDays(store.today, 1 - range.last), store.today) : daysBetween(range.from, range.to);
	});
	const parts = $derived(split(dates));
	const name = $derived(view === 'year' ? year : view === 'month' ? monthName(`${month}-01`) : rangeName(dates[0], dates.at(-1)!));

	const logged = (dates: string[]) => dates.flatMap((day) => entries.get(day) ?? []);
	const days = $derived(logged(dates));
	/** Under the line of more than a month stand only the months, and over half a year their first letters. */
	const labels = $derived(parts.length > 1 ? dates.map((day) => (day.endsWith('-01') ? shortMonth(day).slice(0, dates.length > 186 ? 1 : undefined) : '')) : ticks(dates, 5));
	const flow = $derived(
		view === 'year'
			? months.map((month) => {
					const name = monthName(`${month}-01`);
					return { name, tick: name[0], mood: average(logged(daysOf(month)).flatMap(({ mood }) => mood ?? [])) }; // NaN without a rated day, which counts as none
				})
			: namesOf(dates).map((name, i) => ({ name, tick: labels[i], mood: entries.get(dates[i])?.mood, date: dates[i] }))
	);

	let when: HTMLButtonElement;
	let choosing = $state(false);
	let sharing = $state(false);
	let from = $state('');
	let to = $state('');
	function choose() {
		[from, to] = [dates[0], dates.at(-1)!];
		choosing = true;
	}
	function showRange(next: typeof range) {
		choosing = false;
		range = next;
	}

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
	document.body.style.setProperty('--column', `${document.querySelector('main .card')?.clientWidth ?? 448}`);
}} />

<div class="no-print">
<Header>
	{t('Report')}
	{#snippet right()}
		{#if days.length && view === 'month'}<button class="share" aria-label={t('Share this month')} onclick={() => (sharing = true)}><Glyph name="share" size={22} /></button>
		{:else if days.length}<button class="share" aria-label={t('Print the report or save it as PDF')} onclick={print}><Glyph name="print" size={22} /></button>{/if}
	{/snippet}
</Header>

{#if cantPrint}<p class="hint" role="alert">{t("The print screen didn't open. On an iPhone, the app on your Home Screen can print from iOS 27.3 on.")}</p>{/if}
<div class="tabs">
	{#each [['month', 'Monthly'], ['range', 'Range'], ['year', 'Annual']] as const as [id, text] (id)}<button aria-pressed={view === id} onclick={() => (view = id)}>{t(text)}</button>{/each}
</div>
<button bind:this={when} class="when" onclick={choose}>{name} <Glyph name="down" size={16} /></button>
</div>
<h1>Moodtracker <span>{name}, {t(days.length === 1 ? '{n} logged day' : '{n} logged days', { n: days.length })}</span></h1>

{#if settings.streak && entries.size}<Streak />{/if}
{#if days.length}
	<div class="sides">
	<div>
	{#if view === 'year'}
		<YearInBeans {months} onpick={(month) => { show(month); view = 'month'; when.focus(); scrollTo(0, 0); }} />
	{:else}
		{#each parts as dates}<DailyChart {dates} days={logged(dates)} part={parts.length > 1} />{/each}
		<SleepAnalysis {parts} {days} />
	{/if}
	<MoodFlow points={flow} days={view === 'year' ? [] : days} unit={view === 'year' ? 'months' : 'days'} />
	</div>
	<div>
	<MoodBar {days} />
	<Frequent {days} />
	<BestWorst {days} />
	<DeepDive {days} />
	</div>
	</div>
{:else}
	<p class="empty">{t(({ month: 'Nothing logged this month.', range: 'Nothing logged on these days.', year: 'Nothing logged this year.' } as const)[view])}</p>
{/if}

<Sheet bind:open={choosing} title={t(({ month: 'Go to month', range: 'Choose days', year: 'Go to year' } as const)[view])}>
	{#if view === 'year'}
		<div class="years">
			{#each years as y (y)}<button aria-current={y === year ? 'date' : undefined} onclick={() => show(y + month.slice(4))}>{y}</button>{/each}
		</div>
	{:else if view === 'range'}
		<h3>{t('Up to today')}</h3>
		<div class="lasts">
			{#each [7, 14, 30, 90] as last (last)}<button aria-label={t('Last {n} days', { n: last })} aria-pressed={'last' in range && range.last === last} onclick={() => showRange({ last })}>{dayCount(last)}</button>{/each}
		</div>
		<h3>{t('Or pick up to a year')}</h3>
		<form onsubmit={(e) => { e.preventDefault(); showRange({ from, to }); }}>
			<label>{t('First day')} <input class="field" type="date" required min={addDays(to || store.today, -365)} max={to || store.today} bind:value={from} /></label>
			<label>{t('Last day')} <input class="field" type="date" required min="1900-01-01" max={store.today} bind:value={to} /></label>
			<button class="primary">{t('Show')}</button>
		</form>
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
	.tabs button { font-size: min(0.906rem, 6.4vw); } /* three words side by side, also when the text is large */
	h3 { margin: 0 0 6px; color: var(--muted); font-size: 0.81rem; font-weight: 500; }
	.lasts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(4.6rem, 100%), 1fr)); gap: 6px; margin-bottom: 20px; }
	.lasts button { border-radius: 12px; background: var(--tile); font-size: 0.9rem; }
	.lasts [aria-pressed='true'] { background: var(--soft); color: var(--soft-text); font-weight: 600; }
	form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr)); gap: 12px 10px; }
	label { display: grid; gap: 6px; min-width: 0; color: var(--muted); font-size: 0.81rem; }
	.field { width: 100%; min-width: 0; color: var(--text); font-size: 1rem; }
	form .primary { grid-column: 1 / -1; min-height: 50px; border-radius: 14px; background: var(--accent-strong); }
	.years { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
	.years button { border-radius: 12px; }
	.years [aria-current] { background: var(--soft); color: var(--soft-text); font-weight: 600; }
</style>
