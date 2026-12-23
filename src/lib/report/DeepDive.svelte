<script module lang="ts">
	let chosen = $state<string>(); // kept while the app is open; missing or not logged in this period = the most frequent one
</script>

<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { dayCount } from '#lib/dates.ts';
	import { MOODS, type Entry } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { moodsWith, topIcons } from '#lib/stats.ts';
	import { store } from '#lib/store.svelte.ts';
	import { number, t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';
	/** How the moods spread over the days with one icon. */
	let { days }: { days: Entry[] } = $props();

	const icons = $derived(topIcons(days.filter(({ mood }) => mood)).flatMap(({ id, count }) => {
		const icon = store.icons.get(id);
		return icon ? [{ ...icon, count }] : [];
	}));
	const icon = $derived(icons.find(({ id }) => id === chosen) ?? icons.at(0));
	const moods = $derived(moodsWith(days, icon?.id ?? ''));
	const most = $derived(Math.max(...moods.counts));
	const compared = $derived(
		Math.abs(moods.difference) < 0.1
			? t('were about the same as your average.')
			: t(moods.difference > 0 ? 'were {n} above your average.' : 'were {n} below your average.', { n: number(Math.abs(moods.difference), 1) })
	);
	let choosing = $state(false);
</script>

<section class="card">
	<div class="title"><h2>{t('Icon Deep Dive')}</h2></div>
	{#if icon}
		<button onclick={() => (choosing = true)}>
			<img src="/icons/{icon.image}.svg" alt="" />
			<span><b>{icon.label} <Glyph name="down" size={16} /></b>{t('{days}, average mood {n}', { days: dayCount(icon.count), n: number(moods.average, 1) })}<i class="visually-hidden">{t(', choose another icon')}</i></span>
		</button>
		<div class="columns">
			{#each [5, 4, 3, 2, 1] as const as mood, i (mood)}
				<div>
					<em>{moods.counts[i]}</em>
					<i style:height="{(moods.counts[i] / most) * 72}px" style:background="var(--mood-{mood})"></i>
					<span><Bean {mood} off={!moods.counts[i]} /></span>
					<b class="visually-hidden">{t(MOODS[mood])}</b>
				</div>
			{/each}
		</div>
		<p class="hint">{t('Days with')} <b>{icon.label}</b> {compared}</p>
	{:else}
		<p class="hint">{t('Log an icon on a rated day to see how those days went.')}</p>
	{/if}
</section>

<Sheet bind:open={choosing} title={t('Icon Deep Dive')}>
	<div class="tiles">
		{#each icons as { id, image, label } (id)}
			<div class={{ on: id === icon?.id }}><Tile {image} {label} on pressed={id === icon?.id} onclick={() => { chosen = id; choosing = false; }} /></div>
		{/each}
	</div>
</Sheet>

<style>
	button { display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 10px; padding: 0; border: 0; background: none; text-align: start; }
	img { flex: none; width: 50px; height: 50px; padding: 10px; border-radius: 50%; background: var(--tile-on); }
	button span { min-width: 0; color: var(--muted); font-size: 0.81rem; }
	button b { display: flex; align-items: center; gap: 4px; color: var(--text); font-size: 0.97rem; font-weight: 600; overflow-wrap: anywhere; }
	button b :global(svg) { color: var(--muted); }
	.columns { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: end; gap: 8px; margin: 14px 0 12px; }
	.columns div { display: grid; justify-items: center; gap: 5px; }
	.columns i { width: min(34px, 100%); min-height: 3px; border-radius: 7px; }
	.columns span { width: min(34px, 100%); }
	em { color: var(--muted); font-size: 0.75rem; font-style: normal; font-weight: 600; }
	.tiles .on { margin: -6px -3px; padding: 6px 3px; border-radius: 12px; background: var(--soft); }
</style>
