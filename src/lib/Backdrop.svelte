<script lang="ts">
	import { settings } from '#lib/settings.svelte.ts';
	import { themeOf } from '#lib/themes.ts';
	/** What a theme draws behind the calendar. It stands still while the page scrolls. */
	const scenery = $derived(themeOf(settings.beans).scenery);
</script>

{#if scenery}
	<div class="backdrop" style:--sky={scenery.sky} aria-hidden="true">
		<svg viewBox="0 0 480 240">{#each scenery.shapes as { d, fill } (d)}<path {d} style:fill />{/each}</svg>
	</div>
{/if}

<style>
	/* The border is the ground next to and behind the tab bar. */
	div { position: fixed; inset: 0; z-index: -1; overflow: hidden; border-bottom: calc(78px + env(safe-area-inset-bottom)) solid var(--notch); background: linear-gradient(var(--bg) 40px, var(--sky)); }
	svg { position: absolute; bottom: 0; left: 50%; width: min(100%, 480px); translate: -50%; overflow: visible; }
</style>
