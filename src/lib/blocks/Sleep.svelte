<script lang="ts">
	import type { Block, Period } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import { bedtime, periodsOf, sleepMinutes } from '#lib/stats.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const sleep = $derived(entries.get(date)?.sleep); // [] = didn't sleep, missing = not logged
	const periods = $derived(periodsOf(sleep ?? []));
	const times = $derived(sleep?.length ? periods.length > 0 : settings.sleepTimes); // a day stays as it was logged

	const LONGEST = 1410; // the last half hour before 24 hours
	// Most nights are alike, so an empty day offers what the last logged night before it had.
	const earlier = $derived([...entries.values()].filter((e) => e.date < date && e.sleep?.length).sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => e.sleep!));
	const usual = $derived(earlier.length ? Math.max(30, Math.min(LONGEST, Math.round(sleepMinutes(earlier[0]) / 30) * 30)) : 480);
	const lastNight = (): Period => ({ ...(earlier.map((s) => periodsOf(s)[0]).find(Boolean) ?? { start: '23:00', end: '07:00' }) });

	const total = $derived(sleep ? sleepMinutes(sleep) : usual);
	const setHours = (minutes: number) => saveEntry(date, (e) => { e.sleep = minutes ? [{ minutes }] : []; });
	/** To the next half hour, so 6h 45m goes to 7h or 6h 30m. */
	const more = () => setHours(Math.min(LONGEST, Math.floor(total / 30) * 30 + 30));
	const less = () => setHours(Math.max(0, Math.ceil(total / 30) * 30 - 30));

	/** The next days ask the same way. What this day has keeps its length. */
	function ask(forTimes: boolean) {
		settings.sleepTimes = forTimes;
		if (!sleep?.length) return;
		if (!forTimes) return setHours(Math.min(1439, total)); // a period of 24 hours would end when it starts, which is none
		const { end } = lastNight();
		saveEntry(date, (e) => { e.sleep = [{ start: bedtime(end, total), end }]; });
	}

	const add = () => saveEntry(date, (e) => {
		e.sleep = e.sleep?.length ? [...e.sleep, { start: '13:00', end: '13:30' }] : [lastNight()];
	});
	const clear = () => saveEntry(date, (e) => { delete e.sleep; });
	const remove = (i: number) => saveEntry(date, (e) => {
		e.sleep?.splice(i, 1);
		if (!e.sleep?.length) delete e.sleep;
	});

	/** An emptied field keeps its time. While someone is typing, a half-filled field is 'badInput', and leaving it brings the time back. */
	function edit(input: HTMLInputElement, i: number, edge: 'start' | 'end') {
		if (input.value) saveEntry(date, (e) => { periodsOf(e.sleep!)[i][edge] = input.value; });
		else if (!input.validity.badInput) input.value = periods[i][edge];
	}
</script>

{#snippet length()}
	{#if total >= 60 || !total || times}{Math.floor(total / 60)}<span>{t('h')}</span>{/if}
	{#if total % 60 || times}{total % 60}<span>{t('m')}</span>{/if}
{/snippet}

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		{#if !sleep}<button class="text" onclick={() => saveEntry(date, (e) => { e.sleep = []; })}>{t("Didn't sleep")}</button>
		{:else if !times || !sleep.length}<button class="clear" aria-label={t('Clear')} onclick={clear}><Glyph name="close" /></button>{/if}
		{#if times}<button class="plus" aria-label={t(sleep?.length ? 'Add a nap' : 'Add sleep')} onclick={add}><Glyph name="plus" size={24} /></button>{/if}
	</div>
	<small>{t('Last night and any naps')}</small>

	{#if times}
		{#if sleep}<p class="total">{@render length()}</p>{/if}
		{#each periods as period, i (i)}
			{const hours = $derived(sleepMinutes([period]) / 60)}
			<div class="field">
				{#each ['start', 'end'] as const as edge (edge)}
					{#if edge === 'end'}–{/if}
					<input
						type="time" aria-label={t(edge === 'start' ? 'Fell asleep' : 'Woke up')} value={period[edge]}
						oninput={(e) => edit(e.currentTarget, i, edge)}
						onblur={(e) => (e.currentTarget.value ||= period[edge])}
					/>
				{/each}
				<button class="clear" aria-label={t('Remove')} onclick={() => remove(i)}><Glyph name="close" /></button>
			</div>
			{#if hours > 16}<p class="hint" role="status">{t("That's {n} hours. Check the times.", { n: Math.round(hours) })}</p>{/if}
		{/each}
	{:else}
		<div class="hours">
			<button aria-label={t('Half an hour less')} disabled={!total} onclick={less}><i><Glyph name="minus" size={22} /></i></button>
			{#if sleep}<output class="total">{@render length()}</output>
			{:else}<button class="offer" onclick={() => setHours(usual)}><b class="total">{@render length()}</b><small>{t('Tap to log')}</small></button>{/if}
			<button aria-label={t('Half an hour more')} disabled={total >= LONGEST} onclick={more}><i><Glyph name="plus" size={22} /></i></button>
		</div>
	{/if}
	<button class="text ask" onclick={() => ask(!times)}>{t(times ? 'Only enter the hours' : 'Enter bedtime and wake-up')}</button>
</section>

<style>
	small { color: var(--muted); font-size: 0.81rem; }
	.total { font-size: 1.69rem; font-weight: 700; line-height: 1.2; text-align: center; }
	p.total { margin: 6px 0 10px; }
	.total span { margin-left: 2px; color: var(--muted); font-size: 0.94rem; font-weight: 550; }
	.title .clear { place-items: center end; }

	.hours { display: flex; justify-content: center; align-items: center; gap: 8px; min-height: 64px; margin-top: 6px; }
	.hours output, .offer { flex: 0 1 150px; }
	.hours button { min-height: 52px; padding: 0; border: 0; background: none; color: var(--accent-text); }
	.hours button:disabled { opacity: 0.4; cursor: default; }
	i { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: var(--soft); color: var(--soft-text); }
	.offer b { display: block; color: var(--muted); }
	.offer small { color: inherit; font-weight: 600; }
	.ask { display: block; margin: 4px auto -12px; }

	.field { flex-wrap: wrap; gap: 6px; padding-right: 0; }
	.field + .field, .hint + .field { margin-top: 8px; }
	.field .clear { margin-left: auto; }
	input { font-variant-numeric: tabular-nums; text-align: center; }
</style>
