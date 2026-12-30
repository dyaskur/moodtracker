<script lang="ts">
	import Sheet from '#lib/Sheet.svelte';
	import Tile from '#lib/Tile.svelte';
	/** Picks one of the icons that were logged. */
	let { open = $bindable(), title, icons, chosen, onpick }: { open: boolean; title: string; icons: { id: string; image: string; label: string }[]; chosen?: string; onpick: (id: string) => void } = $props();
</script>

<Sheet bind:open {title}>
	<div class="tiles">
		{#each icons as { id, image, label } (id)}
			<div class={{ on: id === chosen }}><Tile {image} {label} on pressed={id === chosen} onclick={() => { onpick(id); open = false; }} /></div>
		{/each}
	</div>
</Sheet>

<style>
	.tiles .on { margin: -6px -3px; padding: 6px 3px; border-radius: 12px; background: var(--soft); }
</style>
