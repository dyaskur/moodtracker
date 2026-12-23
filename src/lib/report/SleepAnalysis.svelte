<script lang="ts">
	import { clock, namesOf, ticks } from '#lib/dates.ts';
	import type { Entry } from '#lib/db.ts';
	import { average, averageTime, duration, night, periodsOf, sleepMinutes, sleepSpans } from '#lib/stats.ts';
	import { t } from '#lib/text.ts';
	/** When the person slept: one column per day, from 6 PM the evening before to 6 PM. */
	let { parts, days }: { parts: string[][]; days: Entry[] } = $props(); // one chart for each part

	const logged = $derived(days.flatMap(({ date, sleep }) => (sleep ? { date, sleep, total: sleepMinutes(sleep) } : [])));
	const nights = $derived(logged.flatMap(({ sleep }) => night(sleep) ?? []));
	const facts = $derived([
		...(nights.length ? [
			[t('Bedtime'), clock(averageTime(nights.map(({ start }) => start)))],
			[t('Wake-up'), clock(averageTime(nights.map(({ end }) => end)))]
		] : []), // there can be only naps and days without sleep
		[t('Sleep'), duration(Math.round(average(logged.map(({ total }) => total))))]
	]);
	const timed = $derived(logged.map((day) => ({ ...day, periods: periodsOf(day.sleep) })).filter(({ sleep, periods }) => periods.length || !sleep.length)); // a day with only the hours has no place in the chart
	const charts = $derived(parts.map((dates) => {
		const nights = timed.flatMap((day) => (dates.includes(day.date) ? { ...day, n: dates.indexOf(day.date) + 1 } : []));
		const names = namesOf(dates);
		return { nights, labels: ticks(dates, 5), text: nights.map(({ n, periods }) => `${names[n - 1]} ${periods.map(({ start, end }) => t('{start} to {end}', { start: clock(start), end: clock(end) })).join(` ${t('and')} `) || t('no sleep')}`).join(', ') };
	}));

	const LENGTHS = [['short', 'Under 6h'], ['usual', '6h to 9h'], ['long', 'Over 9h']] as const;
	const colour = (length: (typeof LENGTHS)[number][0]) => (length === 'usual' ? 'var(--sleep)' : `var(--sleep-${length})`);
	const lengthOf = (total: number) => (total < 360 ? 'short' : total > 540 ? 'long' : 'usual');

	let width = $state(0);
	const y = (minute: number) => 6 + minute / 9; // 160 px for a day
</script>

<section class="card">
	<div class="title"><h2>{t('Sleep Analysis')}</h2></div>
	{#if logged.length}
		<dl>{#each facts as [name, value] (name)}<div><dt>{name}</dt><dd>{value}</dd></div>{/each}</dl>
		<p>{t(logged.length === 1 ? 'Average of {n} logged day' : 'Average of {n} logged days', { n: logged.length })}</p>
		{#if timed.some(({ periods }) => periods.length)}
		<div class="chart" bind:clientWidth={width}>
			{#if width}{#each charts as { nights, labels, text }, c (c)}
				{const step = $derived((width - 46) / labels.length)}
				{const bar = $derived(Math.min(step - 3, 20))}
				{const x = $derived((n: number) => 46 + (n - 0.5) * step)}
				<svg {width} height="186" role="img" aria-label={t('When you slept: {text}', { text })}>
					{#each ['6 PM', '12 AM', '6 AM', '12 PM', '6 PM'] as const as time, i (i)}
						<line x1="46" x2={width} y1={y(i * 360)} y2={y(i * 360)} /><text x="38" y={y(i * 360) + 4} text-anchor="end">{t(time)}</text>
					{/each}
					{#each nights as { n, periods, total } (n)}
						{#each periods as period, i (i)}
							{#each sleepSpans(period) as { from, to } (from)}<rect x={x(n) - bar / 2} y={y(from)} width={bar} height={Math.max(3, y(to) - y(from))} rx="3" fill={colour(lengthOf(total))} />{/each}
						{:else}<circle cx={x(n)} cy={y(720)} r="2.6" fill="var(--sleep-short)" />{/each}
					{/each}
					{#each labels as label, i (i)}{#if label}<text x={x(i + 1)} y="184" text-anchor="middle">{label}</text>{/if}{/each}
				</svg>
			{/each}{/if}
		</div>
		<ul>{#each LENGTHS as [length, name] (length)}<li><i class="dot" style:background={colour(length)}></i>{t(name)}</li>{/each}</ul>
		{:else}
			<p class="hint">{t('To see when you sleep, enter bedtime and wake-up on a day.')}</p>
		{/if}
	{:else}
		<p class="hint">{t('Log your sleep to see how much you get.')}</p>
	{/if}
</section>

<style>
	dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(6rem, 100%), 1fr)); gap: 8px; margin: 12px 0 0; }
	dl div { padding: 9px 10px; border: 1px solid var(--line); border-radius: 10px; }
	dt { color: var(--muted); font-size: 0.72rem; }
	dd { margin: 2px 0 0; font-size: 0.97rem; font-weight: 650; }
	p:not(.hint) { margin: 8px 0 0; color: var(--muted); font-size: 0.75rem; }
	.chart { margin-top: 12px; }
	svg { display: block; overflow: visible; }
	svg + svg { margin-top: 14px; }
	line { stroke: var(--line); }
	text { fill: var(--muted); font-size: 0.66rem; }
	ul { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 10px 0 0; padding: 0; color: var(--muted); font-size: 0.75rem; list-style: none; }
	li { display: flex; align-items: center; gap: 6px; }
</style>
