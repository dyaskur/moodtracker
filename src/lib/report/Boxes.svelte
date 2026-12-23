<script lang="ts" generics="Item extends { id: string }">
	import type { Snippet } from 'svelte';
	import { store } from '#lib/store.svelte.ts';
	/** Icons by rank, three in a row. `children` is what stands below each name. */
	let { list, children }: { list: Item[]; children: Snippet<[Item]> } = $props();
</script>

<ol>
	{#each list as item, i (item.id)}
		{const icon = $derived(store.icons.get(item.id))}
		{#if icon}
			<li>
				<b>{i + 1}</b>
				<img src="/icons/{icon.image}.svg" alt="" />
				<span class={{ word: !icon.label.includes(' ') }}>{icon.label}</span> <!-- as in Tile.svelte -->
				<em>{@render children(item)}</em>
			</li>
		{/if}
	{/each}
</ol>

<style>
	ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 10px 0 0; padding: 0; list-style: none; }
	li { position: relative; display: grid; grid-template-rows: auto 1fr auto; justify-items: center; gap: 5px; padding: 14px 4px 10px; border: 1px solid var(--line); border-radius: 10px; font-size: 0.78rem; line-height: 1.2; text-align: center; overflow-wrap: anywhere; }
	.word { hyphens: auto; }
	b { position: absolute; top: 7px; left: 10px; font-size: 0.81rem; }
	@media (max-width: 17em) { ol { grid-template-columns: repeat(2, minmax(0, 1fr)); } } /* large text */
	img { width: 44px; height: 44px; padding: 8.5px; border-radius: 50%; background: var(--tile-on); }
	em { display: flex; align-items: center; gap: 4px; color: var(--muted); font-style: normal; font-weight: 600; }
</style>
