<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { saveBlocks, store } from '#lib/store.svelte.ts';
	/** A card that folds down to its title. `logged` is shown next to the title while it is folded. */
	let { block, logged, children }: { block: Block; logged: Snippet; children: Snippet } = $props();

	// The browser also sends 'toggle' when an open block first appears. Only a real change is saved.
	function fold(collapsed: boolean) {
		if (collapsed !== !!block.collapsed) saveBlocks(store.blocks.map((b) => (b.id === block.id ? { ...b, collapsed } : b)));
	}
</script>

<details class="card" open={!block.collapsed} ontoggle={(e) => fold(!e.currentTarget.open)}>
	<summary>
		<h2>{block.name}</h2>
		<span>{#if block.collapsed}{@render logged()}{/if}</span>
		<Glyph name={block.collapsed ? 'down' : 'up'} />
	</summary>
	<div>{@render children()}</div>
</details>

<style>
	details { position: relative; padding: 0; }
	summary { display: flex; align-items: center; gap: 8px; padding: 16px; border-radius: 18px; color: var(--muted); list-style: none; cursor: pointer; }
	summary::-webkit-details-marker { display: none; }
	[open] summary { padding-bottom: 12px; }
	h2 { min-width: 0; margin: 0; overflow-wrap: anywhere; color: var(--text); font-size: 0.97rem; font-weight: 650; }
	span { flex: 1; display: flex; flex-wrap: wrap; justify-content: end; gap: 4px; margin: -2px 0; }
	div { padding: 0 16px 16px; }
</style>
