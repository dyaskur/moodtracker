<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { weekday } from '#lib/dates.ts';
	import { MOODS, type Entry } from '#lib/db.ts';
	import { store } from '#lib/store.svelte.ts';
	let { entry }: { entry: Entry } = $props();

	// In the order of the blocks. Icons that are hidden now still show, because the day used them.
	const icons = $derived(store.blocks.flatMap((b) => b.icons).filter((i) => entry.icons.includes(i.id)));
</script>

<a class="card" href="/entry?date={entry.date}">
	<div class="left">
		{#if entry.mood}<Bean mood={entry.mood} /><span class="visually-hidden">{MOODS[entry.mood]}</span>{/if}
		<b>{Number(entry.date.slice(8))} {weekday(entry.date)}</b>
	</div>
	<div class="right">
		{#if icons.length}
			<div class="icons">
				{#each icons.slice(0, 10) as icon (icon.id)}<i><img src="/icons/{icon.image}.svg" alt={icon.label} /></i>{/each}
				{#if icons.length > 10}<span>+{icons.length - 10}</span>{/if}
			</div>
		{/if}
		{#if entry.note.trim()}<p>{entry.note}</p>{/if}
	</div>
</a>

<style>
	a { display: grid; grid-template-columns: 64px 1fr; color: inherit; text-decoration: none; }
	.left { display: grid; grid-template-columns: 100%; justify-items: center; align-content: start; gap: 8px; padding-right: 12px; border-right: 1px solid var(--line); }
	b { padding: 2px 6px; border-radius: 5px; background: var(--tile); font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
	.right { display: grid; align-content: start; gap: 9px; min-width: 0; padding-left: 14px; }
	.right:not(:has(*))::after { content: 'Tap to add more.'; color: var(--muted); font-size: 0.9rem; }
	.icons { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	i { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--tile-on); }
	img { width: 20px; }
	.icons span { color: var(--muted); font-size: 0.8rem; }
	p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; margin: 0; overflow: hidden; font-size: 0.9rem; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
</style>
