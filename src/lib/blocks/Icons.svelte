<script lang="ts">
	import { untrack } from 'svelte';
	import Fold from '#lib/blocks/Fold.svelte';
	import type { Block } from '#lib/db.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import Tile from '#lib/Tile.svelte';
	let { block, date }: { block: Block; date: string } = $props();

	const picked = $derived(entries.get(date)?.icons ?? []);
	// An icon that was hidden later still shows on days that use it, so it can be taken off.
	const before = untrack(() => picked); // it stays after that, or the next one moves under the finger of a double tap
	const icons = $derived(block.icons.filter((i) => !i.hidden || before.includes(i.id) || picked.includes(i.id)));

	const toggle = (id: string) => saveEntry(date, (e) => {
		e.icons = e.icons.includes(id) ? e.icons.filter((i) => i !== id) : [...e.icons, id];
	});
</script>

<Fold {block}>
	{#snippet logged()}
		{#each icons.filter((i) => picked.includes(i.id)) as icon (icon.id)}<img src="/icons/{icon.image}.svg" alt={icon.label} />{/each}
	{/snippet}
	<div class="tiles">
		{#each icons as icon (icon.id)}
			<Tile image={icon.image} label={icon.label} on={picked.includes(icon.id)} onclick={() => toggle(icon.id)} />
		{/each}
	</div>
	{#if !icons.length}<a class="soft" href="/customize">Add icons</a>{/if}
</Fold>

<style>
	img { width: 26px; padding: 4px; border-radius: 50%; background: var(--tile-on); }
</style>
