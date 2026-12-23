<script lang="ts">
	import Fold from '#lib/blocks/Fold.svelte';
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { progress } from '#lib/goals.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries, store, toggleIcon } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const goals = $derived(store.goals.map((goal) => {
		const done = progress(goal, date, settings.weekStart);
		return { ...goal, done, reached: done >= goal.times, icon: store.icons.get(goal.id)!, today: !!entries.get(date)?.icons.includes(goal.id) };
	}));
	const reached = $derived(goals.filter((goal) => goal.reached).length);
</script>

<div class={{ all: reached && reached === goals.length }}>
	<Fold {block}>
		{#snippet logged()}{#if goals.length}<em class={["pill", { reached: reached === goals.length }]}>{t('{n} of {total} reached', { n: reached, total: goals.length })}</em>{/if}{/snippet}

		{#each goals as { id, icon, times, period, done, reached, today } (id)}
			<button class={{ reached, today }} aria-pressed={today} onclick={() => toggleIcon(date, id)}>
				<i><img src="/icons/{icon.image}.svg" alt="" /></i>
				<span>{icon.label}<small>{t(period === 'week' ? 'this week' : 'this month')}</small></span>
				<em class={['pill', { reached }]}>{#if reached}<Glyph name="tick" size={14} />{/if}{done}/{times}<span class="visually-hidden">{reached ? t(', reached') : ''}</span></em>
			</button>
		{/each}
		{#if goals.length}<a class="text" href="/goals">{t('Edit goals')}</a>{:else}<a class="soft" href="/goals">{t('Set a goal')}</a>{/if}
	</Fold>
</div>

<style>
	.all > :global(.card) { box-shadow: inset 0 0 0 2px var(--gold); }

	button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 50px; padding: 0; border: 0; background: none; text-align: start; }
	i { display: grid; flex: none; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--tile-off); }
	img { width: 60%; filter: grayscale(1) contrast(1.3) brightness(0.75); opacity: 0.42; }
	.today i { background: var(--tile-on); box-shadow: inset 0 0 0 1.5px var(--tile-ring); }
	.today img { filter: none; opacity: 1; }
	.reached.today i { box-shadow: inset 0 0 0 1.5px var(--gold); }
	span { flex: 1; min-width: 0; font-size: 0.906rem; overflow-wrap: anywhere; }
	small { display: block; color: var(--muted); font-size: 0.75rem; font-weight: 400; }
	button.reached > span { color: var(--gold-text); font-weight: 600; }
	.pill { display: inline-flex; flex: none; align-items: center; gap: 3px; padding: 3px 11px; border-radius: 99px; background: var(--tile); color: var(--muted); font-size: 0.81rem; font-style: normal; font-weight: 600; font-variant-numeric: tabular-nums; }
	.pill.reached { background: var(--gold-soft); color: var(--gold-text); }
	.pill :global(svg) { stroke-width: 3; }
	a.text { display: flex; align-items: center; justify-content: center; margin: 4px 0 -10px; text-decoration: none; }
	.soft { margin-top: 0; }
</style>
