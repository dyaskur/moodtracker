<script lang="ts">
	import type { Level, Scale } from '#lib/db.ts';
	/** One level circle, 34 px wide unless the parent sets --size. The mark grows with the level, so colour is never the only sign. */
	let { scale, level, on = true }: { scale: Scale; level: Level; on?: boolean } = $props();
</script>

<svg viewBox="0 0 34 34" class={['level', { on }]} style:--level="var(--{level ? `${scale}-${level}` : 'level-0'})" aria-hidden="true">
	<circle cx="17" cy="17" r="17" />
	{#if level}<circle class="mark" cx="17" cy="17" r={1.5 + 3 * level} />{:else}<rect class="mark" x="11" y="15.5" width="12" height="3" rx="1.5" />{/if}
</svg>

<style>
	svg { display: block; width: var(--size, 34px); border-radius: 50%; fill: var(--tile); }
	.mark { fill: light-dark(#d2d4ce, #666); }
	.on { fill: var(--level); }
	.on .mark { fill: var(--ink); opacity: 0.82; }
</style>
