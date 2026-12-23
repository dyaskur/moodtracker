<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { entries, saveBlocks, saveEntry, store } from '#lib/store.svelte.ts';
	import Tile from '#lib/Tile.svelte';
	let { block, date }: { block: Block; date: string } = $props();

	const picked = $derived(entries.get(date)?.icons ?? []);
	// An icon that was hidden later still shows on days that use it, so it can be taken off.
	const icons = $derived(block.icons.filter((i) => !i.hidden || picked.includes(i.id)));

	const toggle = (id: string) => saveEntry(date, (e) => {
		e.icons = e.icons.includes(id) ? e.icons.filter((i) => i !== id) : [...e.icons, id];
	});

	// The browser also sends 'toggle' when an open block first appears. Only a real change is saved.
	function fold(collapsed: boolean) {
		if (collapsed !== !!block.collapsed) saveBlocks(store.blocks.map((b) => (b.id === block.id ? { ...b, collapsed } : b)));
	}
</script>

<details class="card" open={!block.collapsed} ontoggle={(e) => fold(!e.currentTarget.open)}>
	<summary>
		<h2>{block.name}</h2>
		<span>
			{#if block.collapsed}
				{#each icons.filter((i) => picked.includes(i.id)) as icon (icon.id)}<img src="/icons/{icon.image}.svg" alt={icon.label} />{/each}
			{/if}
		</span>
		<Glyph name={block.collapsed ? 'down' : 'up'} />
	</summary>
	<div class="tiles">
		{#each icons as icon (icon.id)}
			<Tile image={icon.image} label={icon.label} on={picked.includes(icon.id)} onclick={() => toggle(icon.id)} />
		{/each}
	</div>
</details>

<style>
	details { padding: 0; }
	summary { display: flex; align-items: center; gap: 8px; padding: 16px; border-radius: 18px; color: var(--muted); list-style: none; cursor: pointer; }
	summary::-webkit-details-marker { display: none; }
	[open] summary { padding-bottom: 12px; }
	h2 { margin: 0; color: var(--text); font-size: 0.97rem; font-weight: 650; }
	span { flex: 1; display: flex; flex-wrap: wrap; justify-content: end; gap: 4px; margin: -2px 0; }
	img { width: 26px; padding: 4px; border-radius: 50%; background: var(--tile-on); }
	.tiles { padding: 0 16px 16px; }
</style>
