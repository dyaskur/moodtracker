<script lang="ts">
	import { daysOf, monthName } from '#lib/dates.ts';
	import { MOODS, type Mood } from '#lib/db.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	/** `months` are the twelve of one year. Every month is one button, because a single letter is too small to tap. */
	let { months, onpick }: { months: string[]; onpick: (month: string) => void } = $props();

	const moods = $derived(months.flatMap(daysOf).map((day) => entries.get(day)?.mood));
	const text = $derived(([5, 4, 3, 2, 1] as Mood[]).map((mood) => `${moods.filter((m) => m === mood).length} ${t(MOODS[mood])}`).join(', '));
</script>

<section class="card">
	<div class="title"><h2>{t('Year in Beans')}</h2></div>
	<div class="year" role="group" aria-label={t('{year}: {text} days', { year: months[0].slice(0, 4), text })}>
		<div aria-hidden="true">{#each [1, 5, 10, 15, 20, 25, 30] as n (n)}<span style:grid-row={n + 1}>{n}</span>{/each}</div>
		{#each months as month (month)}
			{const name = $derived(monthName(`${month}-01`))}
			<button aria-label={name} disabled={month > store.today} onclick={() => onpick(month)}>
				<span>{name[0]}</span>
				{#each daysOf(month) as day (day)}
					{const mood = $derived(entries.get(day)?.mood)}
					<i style:background={mood && `var(--mood-${mood})`}></i>
				{/each}
			</button>
		{/each}
	</div>
</section>

<style>
	.year { display: grid; grid-template-columns: 18px repeat(12, minmax(0, 1fr)); gap: 3px; margin-top: 12px; }
	.year > * { display: grid; grid-template-rows: 1rem; grid-auto-rows: 13px; align-content: start; gap: 3px; padding: 0; border: 0; border-radius: 4px; background: none; color: var(--muted); font-size: 0.625rem; line-height: 13px; text-align: center; }
	button:disabled { cursor: default; }
	i { border-radius: 4px; background: var(--day-empty); }
</style>
