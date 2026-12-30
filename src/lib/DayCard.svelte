<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { weekday } from '#lib/dates.ts';
	import { MOODS, type Entry } from '#lib/db.ts';
	import { exerciseMinutes, stepCount } from '#lib/exercise.ts';
	import { LEVELS } from '#lib/levels.ts';
	import { plain } from '#lib/markdown.ts';
	import { doses } from '#lib/meds.ts';
	import Photo from '#lib/Photo.svelte';
	import { duration, isMixed, sleepMinutes } from '#lib/stats.ts';
	import { store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { entry }: { entry: Entry } = $props();

	const chips = $derived.by(() => {
		const list: { colour: string; text: string }[] = [];
		for (const { id, name, colour } of store.scales) {
			const level = entry.scales[id];
			if (level) list.push({ colour: `${colour}-${level}`, text: `${name} · ${t(LEVELS[level]).toLowerCase()}` });
		}
		if (isMixed(entry)) list.push({ colour: 'text', text: t('Mixed') });
		if (!list.length && Object.keys(entry.scales).length) list.push({ colour: 'level-0', text: t('Steady day') });
		if (entry.sleep) list.push({ colour: 'sleep', text: entry.sleep.length ? t('{time} sleep', { time: duration(sleepMinutes(entry.sleep)) }) : t('No sleep') });
		if (entry.exercise) list.push({ colour: 'exercise', text: t('{time} exercise', { time: duration(exerciseMinutes(entry.exercise)) }) });
		if (entry.steps !== undefined) list.push({ colour: 'steps', text: stepCount(entry.steps) });
		if (entry.dailyGoals?.length) list.push({ colour: 'accent', text: t('Daily Goals') + ' · ' + entry.dailyGoals.length });
		if (entry.meds) {
			const { taken, of, asNeeded } = doses(entry.meds);
			list.push({ colour: 'accent', text: t('Meds {n}', { n: of ? `${taken}/${of}` : `×${asNeeded}` }) });
		}
		return list;
	});
	// In the order of the blocks. Icons that are hidden now still show, because the day used them.
	const icons = $derived(store.blocks.flatMap((b) => b.icons).filter((i) => entry.icons.includes(i.id)));
</script>

<a class="card" href="/entry?date={entry.date}">
	<div class="left">
		{#if entry.mood}<Bean mood={entry.mood} /><span class="visually-hidden">{t(MOODS[entry.mood])}</span>{/if}
		<b>{Number(entry.date.slice(8))} {weekday(entry.date)}</b>
	</div>
	<div class="right" data-empty={t('Tap to add more.')}>
		{#if chips.length}
			<div class="chips">
				{#each chips as { colour, text }, i (i)}<span><i class="dot" style:background="var(--{colour})"></i>{text}</span>{/each}
			</div>
		{/if}
		{#if icons.length}
			<div class="icons">
				{#each icons.slice(0, 10) as icon (icon.id)}<img src="/icons/{icon.image}.svg" alt={icon.label} />{/each}
				{#if icons.length > 10}<span>+{icons.length - 10}</span>{/if}
			</div>
		{/if}
		{#if entry.title?.trim()}<h3>{entry.title}</h3>{/if}
		{#if entry.note.trim()}<p>{plain(entry.note)}</p>{/if}
		{#if entry.tags}<small>{entry.tags.map((tag) => `#${tag}`).join('  ')}</small>{/if}
		{#if entry.photos.length}<div class="photo"><Photo id={entry.photos[0]} /></div>{/if}
	</div>
</a>

<style>
	a { display: grid; grid-template-columns: max(64px, 2.8rem + 12px) 1fr; color: inherit; text-decoration: none; }
	.left { display: grid; grid-template-columns: 100%; justify-items: center; align-content: start; gap: 8px; padding-right: 12px; border-right: 1px solid var(--line); }
	.left :global(svg) { max-width: 52px; }
	b { padding: 2px 6px; border-radius: 5px; background: var(--tile); font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
	.right { display: grid; align-content: start; gap: 9px; min-width: 0; padding-left: 14px; }
	.right:not(:has(*))::after { content: attr(data-empty); color: var(--muted); font-size: 0.9rem; }
	.chips, .icons { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	.chips span { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px 3px 7px; border-radius: 99px; background: var(--tile); font-size: 0.75rem; }
	img { width: 34px; height: 34px; padding: 7px; border-radius: 50%; background: var(--tile-on); }
	.icons span { color: var(--muted); font-size: 0.8rem; }
	h3 { margin: 0 0 -5px; font-size: 0.94rem; font-weight: 650; overflow-wrap: anywhere; }
	small { color: var(--accent-text); font-size: 0.78rem; font-weight: 550; white-space: pre-wrap; overflow-wrap: anywhere; }
	.photo { height: 130px; border-radius: 12px; background: var(--tile); }
	p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; margin: 0; overflow: hidden; font-size: 0.9rem; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
</style>
