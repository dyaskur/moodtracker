<script module lang="ts">
	let marked = $state<string>(); // the icon whose days stand out; kept while the app is open
</script>

<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { dayCount, shortDate } from '#lib/dates.ts';
	import { MOODS, type Entry, type Mood } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { average, topIcons } from '#lib/stats.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { number, t } from '#lib/text.ts';
	import IconSheet from './IconSheet.svelte';
	/** A line through the mood of each day, or of each month of a year. Without a mood there is no dot, and the line passes over it.
	 * Only points with a date are days, which can be opened and marked. */
	let { points, days = [], unit }: { points: { name: string; tick: string; mood?: number; date?: string }[]; days?: Entry[]; unit: 'days' | 'months' } = $props();

	const moods = [5, 4, 3, 2, 1] as const;
	const id = $props.id();
	const rated = $derived(points.flatMap(({ name, mood, date }, i) => (mood ? { i, name, mood, date } : [])));
	const text = $derived(rated.map(({ name, mood }) => `${name} ${mood in MOODS ? t(MOODS[mood as Mood]) : number(mood, 1)}`).join(', '));

	let width = $state(0);
	const x = (i: number) => 36 + (i * (width - 46)) / (points.length - 1);
	const dot = $derived(Math.min(2.6, (x(1) - x(0)) * 0.4)); // small ones for many days, or they hide the line
	const y = (mood: number) => 14 + (5 - mood) * 25;
	// Level at every point, so a curve never goes past a mood that was logged.
	const line = $derived(rated.map(({ i, mood }, n) => {
		if (!n) return `M${x(i)} ${y(mood)}`;
		const before = rated[n - 1];
		const middle = (x(before.i) + x(i)) / 2;
		return `C${middle} ${y(before.mood)} ${middle} ${y(mood)} ${x(i)} ${y(mood)}`;
	}).join(''));

	const icons = $derived(topIcons(days.filter(({ mood }) => mood)).flatMap(({ id }) => store.icons.get(id) ?? []));
	const icon = $derived(icons.find(({ id }) => id === marked));
	const has = (date?: string) => !!(icon && date && entries.get(date)?.icons.includes(icon.id));
	const those = $derived(rated.filter(({ date }) => has(date)));
	let choosing = $state(false);

	let picked = $state<string>();
	const key = ({ date, name }: { date?: string; name: string }) => date ?? name;
	const at = $derived.by(() => {
		const found = rated.findIndex((point) => key(point) === picked);
		return found < 0 ? rated.length - 1 : found; // another month starts at its last day
	});
	const point = $derived(rated.at(at));
	const title = $derived(point && `${point.date ? shortDate(point.date) : point.name} · ${point.date ? t(MOODS[point.mood as Mood]) : `${t('average mood')} ${number(point.mood, 1)}`}`);
	const about = $derived(point?.date ? (entries.get(point.date)?.icons ?? []).flatMap((id) => store.icons.get(id)?.label ?? []).join(' · ') : '');

	function pick(e: PointerEvent & { currentTarget: HTMLElement }) {
		const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
		picked = key(rated.reduce((best, next) => (Math.abs(x(next.i) - px) < Math.abs(x(best.i) - px) ? next : best)));
	}
	let down: PointerEvent | undefined; // as in the daily chart: up or down is a finger that scrolls the page
	function drag(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (!e.buttons || (down && Math.abs(e.clientX - down.clientX) <= Math.max(8, Math.abs(e.clientY - down.clientY)))) return;
		down = undefined;
		pick(e);
	}
</script>

{#snippet details()}
	<i><Bean mood={Math.round(point!.mood) as Mood} /></i>
	<span><b>{title}</b>{#if about}<small>{about}</small>{/if}</span>
{/snippet}

<section class="card">
	<div class="title"><h2>{t('Mood Flow')}</h2></div>
	{#if rated.length > 1}
		{#if point?.date}<a class="hint readout no-print" href="/entry?date={point.date}">{@render details()}<Glyph name="right" size={18} /></a>
		{:else}<div class="hint readout no-print">{@render details()}</div>{/if}
		<div
			class="chart" role="presentation" bind:clientWidth={width}
			onpointerdown={(e) => { down = e; e.currentTarget.setPointerCapture(e.pointerId); }}
			onpointermove={drag}
			onpointerup={pick}
		>
			<input class="visually-hidden" type="range" min="0" max={rated.length - 1} bind:value={() => at, (n) => { picked = key(rated[n]); }} aria-label={t(unit === 'days' ? 'Day' : 'Month')} aria-valuetext={[title, about].filter(Boolean).join(', ')} />
			{#if width}
				{#each moods as mood (mood)}<i class="face" style:top="{y(mood) - 11}px"><Bean {mood} /></i>{/each}
				<svg {width} height="150" role="img" aria-label={t('Moods, 5 is great and 1 is awful: {text}', { text })}>
					<defs>
						{#each ['line', 'area'] as part (part)}
							<linearGradient id="{id}-{part}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(5)} y2={y(1)}>
								{#each moods as mood, i (mood)}<stop class={part} offset={i / 4} style:--mood="var(--mood-{mood})" />{/each}
							</linearGradient>
						{/each}
					</defs>
					{#each moods as mood (mood)}<line x1={x(0)} x2={x(points.length - 1)} y1={y(mood)} y2={y(mood)} />{/each}
					{#each points as { tick }, i (i)}{#if tick}<text x={x(i)} y="142">{tick}</text>{/if}{/each}
					<path d="{line}V{y(1)}H{x(rated[0].i)}Z" fill="url(#{id}-area)" />
					<path class="flow" d={line} stroke="url(#{id}-line)" />
					{#if point}<line class="guide" x1={x(point.i)} x2={x(point.i)} y1="4" y2={y(1) + 6} />{/if}
					{#each rated as { i, mood, date } (i)}
						{#if !has(date)}<circle class="dot" cx={x(i)} cy={y(mood)} r={dot} style:--mood="var(--mood-{Math.round(mood)})" />{/if}
					{/each}
					{#each those as { i, mood } (i)}<circle class="mark" cx={x(i)} cy={y(mood)} r={Math.max(3, dot * 1.9)} />{/each}
				</svg>
			{/if}
		</div>
		{#if icons.length}
			<div class={['pick', !icon && 'no-print']}>
				<button onclick={() => (choosing = true)}>
					{#if icon}<img src="/icons/{icon.image}.svg" alt="" />{/if}
					<span>{#if icon}<b>{icon.label}</b>{t('{days}, average mood {n}', { days: dayCount(those.length), n: number(average(those.map(({ mood }) => mood)), 1) })}<i class="visually-hidden">{t(', choose another icon')}</i>{:else}{t('Mark the days with an icon')}{/if}</span>
					<Glyph name="down" size={16} />
				</button>
				{#if icon}<button class="clear no-print" aria-label={t('Mark no days')} onclick={() => (marked = undefined)}><Glyph name="close" size={18} /></button>{/if}
			</div>
		{/if}
	{:else}
		<p class="hint">{t(unit === 'days' ? 'Log 2 days to see your flow.' : 'Log 2 months to see your flow.')}</p>
	{/if}
</section>

<IconSheet bind:open={choosing} title={t('Mark the days with an icon')} {icons} chosen={icon?.id} onpick={(id) => (marked = id)} />

<style>
	.readout { display: flex; align-items: center; gap: 10px; min-height: 52px; color: inherit; text-decoration: none; }
	.readout i { flex: none; width: 28px; }
	@media (max-width: 340px) { .readout { min-height: 72px; } } /* two lines for the mood, so the chart stays under the finger */
	.readout span { flex: 1; display: grid; min-width: 0; }
	.readout small { overflow: hidden; color: var(--muted); font-size: 0.78rem; text-overflow: ellipsis; white-space: nowrap; }
	.readout > :global(svg) { color: var(--muted); }
	.chart { position: relative; margin-top: 12px; touch-action: pan-y pinch-zoom; user-select: none; -webkit-user-select: none; }
	.chart:has(:focus-visible) { outline: 2.5px solid var(--accent-text); outline-offset: 4px; border-radius: 4px; }
	.face { position: absolute; left: 0; width: 22px; }
	svg { display: block; overflow: visible; } /* the last label may reach past the edge when the text is large */
	line { stroke: var(--line); }
	.guide { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 3 3; }
	text { fill: var(--muted); font-size: 0.69rem; text-anchor: middle; }
	/* The light moods would be lost on a white card, so the line has them darker there. */
	.line, .dot { --shade: color-mix(in oklab, var(--mood), light-dark(#5b4300, #ffffff) 20%); }
	.line { stop-color: var(--shade); }
	.area { stop-color: var(--mood); stop-opacity: 0.28; }
	.flow { fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
	.dot { fill: var(--shade); }
	.mark { fill: var(--card); stroke: var(--text); stroke-width: 2; }
	.pick { display: flex; align-items: center; margin-top: 6px; }
	.pick button { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--muted); font-size: 0.81rem; text-align: start; }
	.pick button:first-child { flex: 1; min-width: 0; }
	.pick span { min-width: 0; overflow-wrap: anywhere; }
	.pick b { display: block; color: var(--text); font-size: 0.9rem; font-weight: 600; }
	.pick img { flex: none; width: 36px; height: 36px; padding: 7px; border-radius: 50%; background: var(--tile-on); }
	.pick .clear { justify-content: center; width: 44px; margin-right: -12px; }
	@media print { .guide { display: none; } }
</style>
