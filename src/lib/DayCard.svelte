<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { weekday } from '#lib/dates.ts';
	import { MOODS, type Entry, type Scale } from '#lib/db.ts';
	import { exerciseMinutes, stepCount } from '#lib/exercise.ts';
	import { LEVELS, SCALES } from '#lib/levels.ts';
	import { doses } from '#lib/meds.ts';
	import Photo from '#lib/Photo.svelte';
	import { duration, sleepMinutes } from '#lib/stats.ts';
	import { store } from '#lib/store.svelte.ts';
	let { entry }: { entry: Entry } = $props();

	const chips = $derived.by(() => {
		const list: { colour: string; text: string }[] = [];
		for (const scale of Object.keys(SCALES) as Scale[]) {
			const level = entry.scales[scale];
			if (level) list.push({ colour: `${scale}-${level}`, text: `${SCALES[scale].label} · ${LEVELS[level].toLowerCase()}` });
		}
		if (!list.length && Object.keys(entry.scales).length) list.push({ colour: 'level-0', text: 'Steady day' });
		if (entry.sleep) list.push({ colour: 'sleep', text: entry.sleep.length ? `${duration(sleepMinutes(entry.sleep))} sleep` : 'No sleep' });
		if (entry.exercise) list.push({ colour: 'exercise', text: `${duration(exerciseMinutes(entry.exercise))} exercise` });
		if (entry.steps !== undefined) list.push({ colour: 'steps', text: stepCount(entry.steps) });
		if (entry.meds) {
			const { taken, of, asNeeded } = doses(entry.meds);
			list.push({ colour: 'accent', text: of ? `Meds ${taken}/${of}` : `Meds ×${asNeeded}` });
		}
		return list;
	});
	// In the order of the blocks. Icons that are hidden now still show, because the day used them.
	const icons = $derived(store.blocks.flatMap((b) => b.icons).filter((i) => entry.icons.includes(i.id)));
</script>

<a class="card" href="/entry?date={entry.date}">
	<div class="left">
		{#if entry.mood}<Bean mood={entry.mood} /><span class="visually-hidden">{MOODS[entry.mood]}</span>{/if}
		<b>{Number(entry.date.slice(8))} {weekday(entry.date)}</b>
	</div>
	<div class="right">
		{#if chips.length}
			<div class="chips">
				{#each chips as { colour, text } (text)}<span><i class="dot" style:background="var(--{colour})"></i>{text}</span>{/each}
			</div>
		{/if}
		{#if icons.length}
			<div class="icons">
				{#each icons.slice(0, 10) as icon (icon.id)}<img src="/icons/{icon.image}.svg" alt={icon.label} />{/each}
				{#if icons.length > 10}<span>+{icons.length - 10}</span>{/if}
			</div>
		{/if}
		{#if entry.note.trim()}<p>{entry.note}</p>{/if}
		{#if entry.photos.length}<div class="photo"><Photo id={entry.photos[0]} /></div>{/if}
	</div>
</a>

<style>
	a { display: grid; grid-template-columns: max(64px, 2.8rem + 12px) 1fr; color: inherit; text-decoration: none; }
	.left { display: grid; grid-template-columns: 100%; justify-items: center; align-content: start; gap: 8px; padding-right: 12px; border-right: 1px solid var(--line); }
	.left :global(svg) { max-width: 52px; }
	b { padding: 2px 6px; border-radius: 5px; background: var(--tile); font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
	.right { display: grid; align-content: start; gap: 9px; min-width: 0; padding-left: 14px; }
	.right:not(:has(*))::after { content: 'Tap to add more.'; color: var(--muted); font-size: 0.9rem; }
	.chips, .icons { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	.chips span { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px 3px 7px; border-radius: 99px; background: var(--tile); font-size: 0.75rem; }
	img { width: 34px; height: 34px; padding: 7px; border-radius: 50%; background: var(--tile-on); }
	.icons span { color: var(--muted); font-size: 0.8rem; }
	.photo { height: 130px; border-radius: 12px; background: var(--tile); }
	p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; margin: 0; overflow: hidden; font-size: 0.9rem; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
</style>
