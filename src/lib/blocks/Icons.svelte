<script lang="ts">
	import { untrack } from 'svelte';
	import Fold from '#lib/blocks/Fold.svelte';
	import type { Block } from '#lib/db.ts';
	import { entries, toggleIcon } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';
	let { block, date }: { block: Block; date: string } = $props();

	const picked = $derived(entries.get(date)?.icons ?? []);
	// An icon that was hidden later still shows on days that use it, so it can be taken off.
	const before = untrack(() => picked); // it stays after that, or the next one moves under the finger of a double tap
	const icons = $derived(block.icons.filter((i) => !i.hidden || before.includes(i.id) || picked.includes(i.id)));
</script>

<Fold {block}>
	{#snippet logged()}
		{#each icons.filter((i) => picked.includes(i.id)) as icon (icon.id)}<img src="/icons/{icon.image}.svg" alt={icon.label} />{/each}
	{/snippet}
	<div class="tiles">
		{#each icons as icon (icon.id)}
			<Tile image={icon.image} label={icon.label} on={picked.includes(icon.id)} onclick={() => toggleIcon(date, icon.id)} />
		{/each}
	</div>
	{#if !icons.length}<a class="soft" href="/customize">{t('Add icons')}</a>{/if}
</Fold>

<style>
	img { width: 26px; padding: 4px; border-radius: 50%; background: var(--tile-on); }
</style>
