<script lang="ts">
	import Glyph from '#lib/Glyph.svelte';
	import { PRESETS } from '#lib/presets.ts';
	import { named, t } from '#lib/text.ts';
	/** The five conditions, any number of them picked. */
	let { picked, ontoggle }: { picked: string[]; ontoggle: (condition: string) => void } = $props();
</script>

<div role="group" aria-label={t('Conditions')}>
	{#each Object.keys(PRESETS) as condition (condition)}
		<button aria-pressed={picked.includes(condition)} onclick={() => ontoggle(condition)}><i><Glyph name="tick" size={22} /></i>{named(condition)}</button>
	{/each}
</div>

<style>
	div { display: grid; gap: 10px; }
	button { display: flex; flex-direction: row-reverse; justify-content: space-between; align-items: center; min-height: 56px; padding: 0 18px; border: 0; border-radius: 16px; background: var(--card); font-weight: 550; }
	i { display: grid; place-items: center; width: 26px; height: 26px; border: 2px solid var(--faint); border-radius: 50%; color: transparent; }
	i :global(svg) { stroke-width: 3; }
	[aria-pressed='true'] { background: var(--soft); color: var(--soft-text); }
	[aria-pressed='true'] i { border-color: var(--accent-strong); background: var(--accent-strong); color: var(--on-accent); }
</style>
