<script lang="ts">
	import { addDays, dayCount, daysBetween, longDate, weekday } from '#lib/dates.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { streaks } from '#lib/stats.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { number, t } from '#lib/text.ts';
	/** The last five days and how many were logged in a row. Always about now, whichever month the report shows. */
	const week = $derived(daysBetween(addDays(store.today, -4), store.today));
	const row = $derived(streaks([...entries.keys()], store.today));
</script>

<section class="card no-print">
	<div class="title"><h2>{t('Days in a row')}</h2></div>
	<div class="row">
		{#each week as day, i (day)}
			{const on = $derived(entries.has(day))}
			{const today = $derived(day === store.today)}
			<a href="/entry?date={day}" class={{ on, today, joined: on && i && entries.has(week[i - 1]) }} aria-label="{today ? t('Today') : longDate(day)}: {t(on ? 'Logged' : 'Not logged')}">
				<i>{#if on}<Glyph name="tick" size={18} />{:else if today}?{:else}<Glyph name="plus" size={16} />{/if}</i>
				<span>{today ? t('Today') : weekday(day)}</span>
			</a>
		{/each}
		{#if row.current}<b><span class="visually-hidden">{t('Now: {days}', { days: dayCount(row.current) })}</span><span aria-hidden="true">{number(row.current)}</span></b>{/if}
	</div>
	<p class="hint">{#if !row.current}{t('Every day you log counts. Start again whenever you like.')}{' '}{/if}{t('Longest: {days}', { days: dayCount(row.longest) })}</p>
</section>

<style>
	.row { display: flex; align-items: start; margin-top: 12px; }
	a { position: relative; flex: 1; display: grid; justify-items: center; gap: 6px; min-width: 0; color: var(--muted); font-size: min(0.75rem, 5vw); text-decoration: none; }
	i { z-index: 1; display: grid; place-items: center; width: 36px; height: 36px; border: 1.5px solid var(--faint); border-radius: 50%; background: var(--card); font-size: 1rem; font-style: normal; font-weight: 650; }
	.today i { border-color: var(--accent); color: var(--accent-text); }
	.on i { border-color: var(--accent-strong); background: var(--accent-strong); color: var(--on-accent); }
	/* The line to the day before, green when both were logged. */
	a + a::before { content: ''; position: absolute; top: 17px; right: 50%; width: 100%; height: 2px; background: var(--faint); }
	a.joined::before { top: 16px; height: 4px; background: var(--accent-strong); }
	b { flex: none; display: grid; place-items: center; min-width: 54px; height: 36px; margin-left: 8px; padding: 0 12px; border-radius: 18px; background: var(--soft); color: var(--soft-text); font-size: 1.06rem; }
	.hint { margin-top: 12px; }
</style>
