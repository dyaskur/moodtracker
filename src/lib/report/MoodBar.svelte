<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { MOODS, type Entry } from '#lib/db.ts';
	import { percentages } from '#lib/stats.ts';
	import { t } from '#lib/text.ts';
	let { days }: { days: Entry[] } = $props();

	const moods = [5, 4, 3, 2, 1] as const;
	const counts = $derived(moods.map((mood) => days.filter((day) => day.mood === mood).length));
	const shares = $derived(percentages(counts));
	const most = $derived(Math.max(...counts));
</script>

<section class="card">
	<div class="title"><h2>{t('Mood Bar')}</h2></div>
	{#if most}
		<div class="shares">
			{#each moods as mood, i (mood)}
				<div class={{ top: counts[i] === most }}>
					<i><Bean {mood} off={!counts[i]} /></i>
					<span class="visually-hidden">{t(MOODS[mood])}</span><em>{shares[i]}%</em>
				</div>
			{/each}
		</div>
		<div class="bar">{#each moods as mood, i (mood)}<i style:flex={counts[i]} style:background="var(--mood-{mood})"></i>{/each}</div>
	{:else}
		<p class="hint">{t('Rate a day to see your mix of moods.')}</p>
	{/if}
</section>

<style>
	.shares { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: end; margin: 12px 0; }
	.shares div { display: grid; justify-items: center; gap: 7px; }
	.shares i { width: 42px; }
	em { padding: 2px max(1px, 15px - 0.375rem); border-radius: 99px; background: var(--tile); color: var(--muted); font-size: min(0.75rem, 6vw); font-style: normal; font-weight: 600; } /* 9px, and less with larger text, so the labels stay side by side */
	.top i { width: 52px; }
	.top em { background: var(--soft); color: var(--soft-text); }
	.bar { display: flex; height: 28px; border-radius: 14px; overflow: hidden; }
</style>
