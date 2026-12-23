<script lang="ts">
	import { MOODS, type Mood } from '#lib/db.ts';
	/** A line through the mood of each day of a month, or each month of a year. Without a mood there is no dot, and the line passes over it. */
	let { points, unit }: { points: { name: string; tick: string; mood?: number }[]; unit: 'days' | 'months' } = $props();

	const rated = $derived(points.flatMap(({ name, mood }, i) => (mood ? { i, name, mood } : [])));
	const text = $derived(rated.map(({ name, mood }) => `${name} ${MOODS[mood as Mood] ?? mood.toFixed(1)}`).join(', '));

	let width = $state(0);
	const x = (i: number) => 28 + (i * (width - 35)) / (points.length - 1);
	const y = (mood: number) => 12 + (5 - mood) * 19;
</script>

<section class="card">
	<div class="title"><h2>Mood Flow</h2></div>
	{#if rated.length > 1}
		<div class="chart" bind:clientWidth={width}>
			{#if width}
				<svg {width} height="122" role="img" aria-label="Moods, 5 is great and 1 is awful: {text}">
					{#each [5, 4, 3, 2, 1] as mood (mood)}<circle cx="7" cy={y(mood)} r="5" fill="var(--mood-{mood})" />{/each}
					{#each points as { tick }, i (i)}
						{#if tick}<line x1={x(i)} x2={x(i)} y1="4" y2="98" /><text x={x(i)} y="116">{tick}</text>{/if}
					{/each}
					<polyline points={rated.map(({ i, mood }) => `${x(i)},${y(mood)}`).join(' ')} />
					{#each rated as { i, mood } (i)}<circle cx={x(i)} cy={y(mood)} r="2.6" fill="var(--accent)" />{/each}
				</svg>
			{/if}
		</div>
	{:else}
		<p class="hint">Log 2 {unit} to see your flow.</p>
	{/if}
</section>

<style>
	.chart { margin-top: 10px; }
	svg { display: block; overflow: visible; } /* the last label may reach past the edge when the text is large */
	line { stroke: var(--line); }
	text { fill: var(--muted); font-size: 0.69rem; text-anchor: middle; }
	polyline { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
</style>
