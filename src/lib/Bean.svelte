<script lang="ts">
	import type { Mood } from '#lib/db.ts';
	let { mood, off = false }: { mood: Mood; off?: boolean } = $props();
</script>

<svg viewBox="0 0 100 100" class={{ off }} style:--bean="var(--mood-{mood})" aria-hidden="true">
	<path class="body" d="M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z" />
	{#if mood === 5}
		<path d="M31 52q19 6 38 0q0 21-19 21t-19-21z" /><circle cx="35" cy="40" r="4" /><circle cx="65" cy="40" r="4" />
	{:else if mood === 4}
		<path class="line" d="M39 55q11 10 22 0" /><circle cx="35" cy="42" r="4" /><circle cx="65" cy="42" r="4" />
	{:else if mood === 3}
		<path class="line" d="M42 58h16" /><circle cx="35" cy="44" r="4" /><circle cx="65" cy="44" r="4" />
	{:else if mood === 2}
		<path class="line" d="M39 63q11-10 22 0" /><circle cx="35" cy="44" r="4" /><circle cx="65" cy="44" r="4" />
	{:else}
		<path class="line" d="M29 45l9-4M71 45l-9-4" /><path d="M32 69q1-17 18-17t18 17q-18-6-36 0z" /><path class="tear" d="M73 48q6 8 0 12q-6-4 0-12z" />
	{/if}
</svg>

<style>
	svg { display: block; width: 100%; fill: var(--ink); }
	.body { fill: var(--bean); }
	.line { fill: none; stroke: var(--ink); stroke-width: 4.5; stroke-linecap: round; stroke-linejoin: round; }
	.tear { fill: #cfe6f7; }
	.off { --bean: var(--bean-off) !important; --ink: var(--bean-off-ink); }
	.off .tear { fill: var(--bean-off-ink); }
</style>
