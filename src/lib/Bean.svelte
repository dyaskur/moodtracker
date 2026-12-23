<script lang="ts">
	import type { Mood } from '#lib/db.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { FACES, THEMES, type Shape, type Theme } from '#lib/themes.ts';
	let { mood, off = false, theme = settings.beans }: { mood: Mood; off?: boolean; theme?: Theme } = $props();

	const { body, face = { x: 50, y: 50, scale: 1 } } = $derived(THEMES[theme].looks[mood]);
</script>

{#snippet shapes(list: Shape[])}
	{#each list as { d, fill, line } (d)}<path {d} class={line ? 'line' : fill} />{/each}
{/snippet}

<svg viewBox="0 0 100 100" class={{ off }} style:--bean="var(--mood-{mood})" style:--extra="var(--extra-{mood})" aria-hidden="true">
	{@render shapes(body)}
	<g transform="translate({face.x} {face.y}) scale({face.scale}) translate(-50 -50)">{@render shapes(FACES[mood])}</g>
</svg>

<style>
	svg { display: block; width: 100%; fill: var(--ink); }
	.bean { fill: var(--bean); }
	.extra { fill: var(--extra); }
	.line { fill: none; stroke: var(--ink); stroke-width: 4.5; stroke-linecap: round; stroke-linejoin: round; }
	.tear { fill: #cfe6f7; }
	.off { --bean: var(--bean-off) !important; --extra: var(--bean-off) !important; --ink: var(--bean-off-ink); }
	.off .tear { fill: var(--bean-off-ink); }
</style>
