<script lang="ts">
	import type { Mood } from '#lib/db.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { FACES, themeOf, type Shape, type Theme } from '#lib/themes.ts';
	let { mood, off = false, theme = settings.beans }: { mood: Mood; off?: boolean; theme?: Theme } = $props();

	const { looks, faces } = $derived(themeOf(theme));
	const face = $derived(faces?.[mood]);
	const paint = (name?: string) => (!name ? 'none' : name.startsWith('#') ? name : name === 'tear' ? 'var(--tear)' : `var(--${name})`);
</script>

{#snippet shapes(list: Shape[])}
	{#each list as { d, fill, line, width = 4.5 } (d)}<path {d} style:fill={paint(fill)} style:stroke={paint(line)} style:stroke-width={line && width} />{/each}
{/snippet}

<!-- A bean that wasn't chosen loses its colour. A thing with many colours turns grey and pale, or its parts would run together. -->
<svg viewBox="0 0 100 100" class={{ off: off && face, pale: off && !face }} style:--bean="var(--mood-{mood})" style:--extra="var(--extra-{mood})" aria-hidden="true">
	{@render shapes(looks[mood])}
	{#if face}<g transform="translate({face.x} {face.y}) scale({face.scale}) translate(-50 -50)">{@render shapes(FACES[mood])}</g>{/if}
</svg>

<style>
	svg { --tear: #cfe6f7; display: block; width: 100%; stroke-linecap: round; stroke-linejoin: round; }
	.off { --bean: var(--bean-off) !important; --extra: var(--bean-off) !important; --ink: var(--bean-off-ink); --tear: var(--bean-off-ink); }
	.pale { filter: grayscale(1); opacity: 0.38; }
</style>
