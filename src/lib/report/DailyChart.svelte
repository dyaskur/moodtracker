<script lang="ts">
	import { untrack } from 'svelte';
	import { dayCount, inOneMonth, rangeName, shortDate, shortDay, ticks, weekday } from '#lib/dates.ts';
	import type { Entry } from '#lib/db.ts';
	import { exerciseMinutes, stepCount } from '#lib/exercise.ts';
	import { LEVELS } from '#lib/levels.ts';
	import { doseChanges } from '#lib/meds.ts';
	import { average, duration, isMixed, sleepMinutes, topIcons } from '#lib/stats.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { named, number, t } from '#lib/text.ts';
	/** One row per thing that was logged, all of them as wide as the card, so a day has the same x in every row. */
	let { dates, days, part = false }: { dates: string[]; days: Entry[]; part?: boolean } = $props(); // `part`: one of several charts, so it says which days it has

	const nth = (day: Entry) => dates.indexOf(day.date) + 1;

	const scales = $derived(store.scales.filter(({ id, hidden }) => !hidden && days.some((day) => day.scales[id] !== undefined)));
	const isPole = ({ id }: { id: string }) => id === 'elevated' || id === 'depressed'; // these two share one row, up and down from the middle
	const poles = $derived(scales.filter(isPole));
	const mixed = $derived(poles.length === 2 ? days.filter(isMixed) : []);
	const others = $derived(scales.filter((scale) => !isPole(scale)));
	const nights = $derived(days.flatMap((day) => (day.sleep ? { n: nth(day), minutes: sleepMinutes(day.sleep) } : [])));
	const moves = $derived(days.flatMap((day) => (day.exercise ? { n: nth(day), value: exerciseMinutes(day.exercise) } : [])));
	const walks = $derived(days.flatMap((day) => (day.steps === undefined ? [] : { n: nth(day), value: day.steps })));
	const planOf = ({ dose, of }: { dose: string; of: number }) => `${dose} ${of ? `×${of}` : t('as needed')}`.trim();
	const meds = $derived(
		store.meds.flatMap(({ id, name }) => {
			const logged = days.flatMap((day) => (day.meds?.[id] ? { n: nth(day), ...day.meds[id] } : []));
			if (!logged.length) return [];
			const plans = new Set(logged.map(planOf)); // two when the dose changed
			const planned = logged.filter(({ of }) => of); // a day with it as needed can't miss a dose
			const full = planned.filter(({ taken, of }) => taken >= of).length;
			const note = planned.length ? t('{n} of {total}', { n: full, total: dayCount(planned.length) }) : dayCount(logged.length);
			return { id, name, label: `${name} ${[...plans].join(' → ')}`, note, logged, changes: doseChanges(id, days, entries.values()) };
		})
	);
	const symptoms = $derived.by(() => {
		const block = store.blocks.find(({ id }) => id === 'symptoms');
		return topIcons(days).filter(({ id }) => block?.icons.some((icon) => icon.id === id));
	});
	let all = $state(false);

	/** What the rows have for one day, in words. */
	function words(day?: Entry) {
		if (!day) return t('Not logged');
		const levels = scales.filter(({ id }) => day.scales[id] !== undefined);
		const parts = levels.filter(({ id }) => day.scales[id]).map(({ id, name }) => `${name} ${t(LEVELS[day.scales[id]!]).toLowerCase()}`);
		if (mixed.includes(day)) parts.push(t('Mixed').toLowerCase());
		if (levels.length && !Object.values(day.scales).some(Boolean)) parts.push(t('Steady day')); // also looks at scales that are off in Settings

		if (day.sleep) parts.push(day.sleep.length ? t('{time} sleep', { time: duration(sleepMinutes(day.sleep)) }) : t('No sleep'));

		for (const { name, minutes } of day.exercise ?? []) parts.push(`${named(name)} ${duration(minutes)}`);
		if (day.steps !== undefined) parts.push(stepCount(day.steps));

		for (const { id, name, changes } of meds) if (changes.includes(day.date)) parts.push(`${name}: ${t('new dose')} ${planOf(day.meds![id])}`);
		const doses = store.meds.flatMap(({ id, name }) => (day.meds?.[id] ? { name, ...day.meds[id] } : []));
		const planned = doses.filter(({ of }) => of);
		const missed = planned.filter(({ taken, of }) => taken < of);
		if (planned.length && !missed.length) parts.push(t('All meds taken'));
		parts.push(...missed.map(({ name, taken, of }) => `${name} ${t('{n} of {total}', { n: taken, total: of })}`));
		parts.push(...doses.filter(({ of }) => !of).map(({ name, taken }) => `${name} ×${taken}`));

		parts.push(...symptoms.filter(({ id }) => day.icons.includes(id)).map(({ id }) => store.icons.get(id)!.label));
		return parts.map((part) => part.replaceAll(' ', '\u00a0')).join('\u00a0· ') || t('Nothing for this chart'); // lines only break between the parts
	}
	const dayName = (date: string) => (inOneMonth(dates) ? `${weekday(date)} ${Number(date.slice(8))}` : shortDate(date));
	const texts = $derived(dates.map((date) => words(entries.get(date))));

	let width = $state(0);
	const step = $derived(width / dates.length);
	const bar = $derived(Math.min(step - 3, 20)); // a few days would give very wide ones
	const x = (n: number) => (n - 0.5) * step;

	let chosen = $derived.by(() => {
		dates; // only other days start over, and not a day saved in another window
		return untrack(() => (days.length ? nth(days.at(-1)!) : 1));
	});
	function point(e: PointerEvent & { currentTarget: HTMLElement }) {
		const from = e.currentTarget.getBoundingClientRect().left;
		chosen = Math.min(dates.length, Math.max(1, Math.ceil((e.clientX - from) / step)));
	}
	let down: PointerEvent | undefined; // the start of a drag, until it goes sideways: up or down is a finger that scrolls the page
	function drag(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (!e.buttons || (down && Math.abs(e.clientX - down.clientX) <= Math.max(8, Math.abs(e.clientY - down.clientY)))) return;
		down = undefined;
		point(e);
	}
</script>

{#snippet label(text: string, note = '', colour = '')}
	<div class="label"><span>{#if colour}<i class="dot" style:background="var(--{colour}-2)"></i>{/if}{text}</span><span>{note}</span></div>
{/snippet}

{#snippet bars(list: typeof moves, full: number, colour: string)}
	{const most = $derived(Math.max(full, ...list.map(({ value }) => value)))}
	<svg {width} height="28" aria-hidden="true">
		{#each list as { n, value } (n)}
			{const height = $derived(Math.max(2, (value / most) * 27))}
			<rect x={x(n) - bar / 2} y={28 - height} width={bar} {height} rx={Math.min(3, height / 2)} fill={colour} />
		{/each}
	</svg>
{/snippet}

<section class="card">
	<div class="title"><h2>{t('Daily chart')}</h2>{#if part}<small>{rangeName(dates[0], dates.at(-1)!)}</small>{/if}</div>
	{#if !days.length}
		<p class="hint">{t('Nothing logged on these days.')}</p>
	{:else if scales.length || nights.length || moves.length || walks.length || meds.length || symptoms.length}
		<div class="hint readout">
			{#each dates as date, i (date)}<p class={{ chosen: i + 1 === chosen }}><b>{dayName(date)}</b> {texts[i]}</p>{/each}
		</div>
		<div
			class="rows" role="presentation" bind:clientWidth={width} style:--step="{step}px"
			onpointerdown={(e) => { down = e; e.currentTarget.setPointerCapture(e.pointerId); }}
			onpointermove={drag}
			onpointerup={point}
		>
			<input class="visually-hidden" type="range" min="1" max={dates.length} bind:value={chosen} aria-label={t('Day')} aria-valuetext="{dayName(dates[chosen - 1])}, {texts[chosen - 1]}" />
			{#if width}
				<div class="axis" aria-hidden="true">{#each ticks(dates, 7) as label, i (i)}{#if label}<span style:left="{x(i + 1)}px">{label}</span>{/if}{/each}</div>
				<div class="guide" style:left="{x(chosen)}px"></div>

				{#if poles.length}
					{#each poles.filter(({ id }) => id === 'elevated') as { id, name } (id)}{@render label(name, mixed.length ? `◆ ${t('Mixed')}: ${dayCount(mixed.length)}` : '', id)}{/each}
					<svg {width} height="84" aria-hidden="true">
						<line x2={width} y1="42" y2="42" />
						{#each days as day (day.date)}
							{#each poles as { id } (id)}
								{const level = $derived(day.scales[id])}
								{#if level}<rect x={x(nth(day)) - bar / 2} y={id === 'elevated' ? 42 - 13 * level : 43} width={bar} height={13 * level - 1} rx="3" fill="var(--{id}-{level})" />{/if}
							{/each}
							{#if poles.some(({ id }) => day.scales[id] === 0) && !poles.some(({ id }) => day.scales[id])}<circle cx={x(nth(day))} cy="42" r="2.4" fill="var(--accent)" />{/if}
						{/each}
						{#each mixed as day (day.date)}<path class="both" d="M{x(nth(day))} 37.5l4.5 4.5-4.5 4.5-4.5-4.5z" />{/each}
					</svg>
					{#each poles.filter(({ id }) => id === 'depressed') as { id, name } (id)}{@render label(name, '', id)}{/each}
				{/if}

				{#each others as { id, name, colour } (id)}
					{@render label(name, '', colour)}
					<svg {width} height="20" aria-hidden="true">
						{#each days as day (day.date)}
							{const level = $derived(day.scales[id])}
							{#if level}<rect x={x(nth(day)) - bar / 2} y={19 - 6 * level} width={bar} height={6 * level} rx="2.5" fill="var(--{colour}-{level})" />
							{:else if level === 0}<circle cx={x(nth(day))} cy="17.5" r="1.4" fill="var(--faint)" />{/if}
						{/each}
					</svg>
				{/each}

				{#if nights.length}
					{@render label(t('Sleep'), t('avg {value}', { value: duration(Math.round(average(nights.map(({ minutes }) => minutes)))) }))}
					<svg {width} height="46" aria-hidden="true">
						<rect {width} y="11.8" height="7.6" fill="var(--sleep-band)" />
						{#each nights as { n, minutes } (n)}
							{const height = $derived(Math.min(minutes / 60, 12) * 3.8)}
							{#if minutes}<rect x={x(n) - bar / 2} y={46 - height} width={bar} {height} rx="3" fill="var(--sleep{minutes < 360 ? '-short' : ''})" />
							{:else}<circle cx={x(n)} cy="43.6" r="2.4" fill="var(--sleep-short)" />{/if}
						{/each}
					</svg>
				{/if}

				{#if moves.length}
					{@render label(t('Exercise'), t('{time} in {days}', { time: duration(moves.reduce((sum, { value }) => sum + value, 0)), days: dayCount(moves.length) }))}
					{@render bars(moves, 60, 'var(--exercise)')}
				{/if}
				{#if walks.length}
					{@render label(t('Steps'), t('avg {value}', { value: number(average(walks.map(({ value }) => value))) }))}
					{@render bars(walks, 10000, 'var(--steps)')}
				{/if}

				{#each meds as med (med.id)}
					{@render label(med.label, med.note)}
					<svg {width} height="14" aria-hidden="true">
						{#each med.logged as { n, taken, of } (n)}
							{#if taken >= of}<circle cx={x(n)} cy="7" r="3.7" fill="var(--accent)" />
							{:else}
								<circle class="ring" cx={x(n)} cy="7" r="3.1" />
								{#if taken}<path d="M{x(n)} 3.9a3.1 3.1 0 0 0 0 6.2z" fill="var(--accent)" />{/if}
							{/if}
						{/each}
					</svg>
					{#if med.changes.length}
						<svg {width} height="8" aria-hidden="true">{#each med.changes as date (date)}<path class="new" d="M{x(dates.indexOf(date) + 1)} 0l4.5 7h-9z" />{/each}</svg>
						<div class="label"><span class="muted">▲ {t('New dose: {days}', { days: med.changes.map(shortDay).join(', ') })}</span></div>
					{/if}
				{/each}

				{#each all ? symptoms : symptoms.slice(0, 5) as { id, count } (id)}
					{@render label(store.icons.get(id)!.label, dayCount(count))}
					<svg {width} height="14" aria-hidden="true">
						{#each days as day (day.date)}
							{const on = $derived(day.icons.includes(id))}
							<circle cx={x(nth(day))} cy="7" r={on ? 3.7 : 1.4} fill="var(--{on ? 'muted' : 'faint'})" />
						{/each}
					</svg>
				{/each}
			{/if}
		</div>
		{#if symptoms.length > 5}<button class="text no-print" onclick={() => (all = !all)}>{all ? t('Show fewer') : t('Show all {n}', { n: symptoms.length })}</button>{/if}
	{:else}
		<p class="hint">{t('Log highs & lows, sleep or medications to see them side by side.')}</p>
	{/if}
</section>

<style>
	/* The texts of all days lie on top of each other, so the box fits the longest and the chart never jumps. */
	.readout { display: grid; }
	.readout p { grid-area: 1 / 1; margin: 0; overflow-wrap: anywhere; visibility: hidden; }
	.readout .chosen { visibility: visible; }

	@media print { .readout, .guide { display: none; } } /* both are about one day */

	.rows { position: relative; margin-top: 8px; touch-action: pan-y pinch-zoom; user-select: none; -webkit-user-select: none; }
	.rows:has(:focus-visible) { outline: 2.5px solid var(--accent-text); outline-offset: 4px; border-radius: 4px; }
	.axis { position: relative; height: 1rem; color: var(--muted); font-size: 0.69rem; }
	.axis span { position: absolute; translate: -50%; }
	.guide { position: absolute; inset: 1.25rem auto 0; border-left: 1.5px dashed var(--accent); translate: -50%; }
	.label { display: flex; justify-content: space-between; gap: 12px; margin: 9px 0 3px; color: var(--muted); font-size: 0.75rem; }
	.label span { position: relative; background: var(--card); } /* the dashed line passes behind the words */
	.label span:first-child { color: var(--text); font-weight: 550; overflow-wrap: anywhere; }
	.label span:last-child { flex: none; }
	.label .dot { margin-right: 6px; }
	svg { display: block; background: repeating-linear-gradient(90deg, var(--line) 0 1px, #0000 1px calc(7 * var(--step))) calc(var(--step) / 2 - 0.5px) 0; } /* a line every week, from day 1 */
	.title small { color: var(--muted); font-size: 0.75rem; }
	.label span.muted { flex: auto; color: var(--muted); font-weight: 400; }
	.both { fill: var(--text); stroke: var(--card); stroke-width: 1.5; paint-order: stroke; }
	.new { fill: var(--text); }
	line { stroke: var(--faint); stroke-width: 1.2; }
	.ring { fill: none; stroke: var(--muted); stroke-width: 1.4; }
</style>
