<script lang="ts">
	import { untrack } from 'svelte';
	import Fold from '#lib/blocks/Fold.svelte';
	import type { Block, Level as Step } from '#lib/db.ts';
	import Level from '#lib/Level.svelte';
	import { LEVELS } from '#lib/levels.ts';
	import RowSheet from '#lib/RowSheet.svelte';
	import { entries, saveEntry, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const levels = $derived(entries.get(date)?.scales ?? {});
	// A row that was switched off later still shows on days that use it, like a hidden icon.
	const before = untrack(() => levels); // it stays after that, or the next row moves under the finger of a double tap
	const scales = $derived(store.scales.filter(({ id, hidden }) => !hidden || before[id] !== undefined || levels[id] !== undefined));
	let tapped = $state<string>();
	const last = $derived(scales.find(({ id }) => id === tapped)); // the line under the grid explains its level
	const lastLevel = $derived(last && levels[last.id]);
	const both = $derived(!!levels.elevated && !!levels.depressed);
	const nameOf = (id: string) => store.scales.find((scale) => scale.id === id)!.name;
	let adding = $state(false);

	/** Without a level, or with the one that is already set, the row goes back to 'not logged'. */
	function set(id: string, level?: Step) {
		tapped = id;
		saveEntry(date, (e) => {
			if (level === undefined || level === e.scales[id]) delete e.scales[id];
			else e.scales[id] = level;
			if (!e.scales.elevated || !e.scales.depressed) delete e.mixed;
		});
	}

	const allNone = () => saveEntry(date, (e) => { for (const { id, hidden } of scales) if (!hidden) e.scales[id] = 0; });
</script>

<Fold {block}>
	{#snippet logged()}
		{#each scales as { id, name, colour } (id)}
			{const level = $derived(levels[id])}
			{#if level !== undefined}<i role="img" aria-label="{name} {t(LEVELS[level])}"><Level {colour} {level} /></i>{/if}
		{/each}
	{/snippet}

	{#if !Object.keys(levels).length}<button class="text none" onclick={allNone}>{t('All none')}</button>{/if}

	<div class="grid">
		<div class="head" aria-hidden="true"><span>{t('Strongest today')}</span><span>{t('None')}</span><span>{t('Mild')}</span><span>{t('Mod.')}</span><span>{t('Severe')}</span></div>
		{#each scales as { id, name, colour } (id)}
			<div role="radiogroup" aria-label={name}>
				<span><i class="dot" style:background="var(--{colour}-2)"></i><b>{name}</b></span>
				{#each [0, 1, 2, 3] as const as level (level)}
					{const on = $derived(levels[id] === level)}
					<label>
						<!-- 'click' and not 'change', because only 'click' also reports a tap on the level that is already set. -->
						<input
							class="visually-hidden" type="radio" name={id} aria-label={t(LEVELS[level])} checked={on}
							onclick={() => set(id, level)}
							onkeydown={(e) => { if (e.key === 'Backspace') { e.preventDefault(); set(id); } }}
						/>
						<Level {colour} {level} {on} />
					</label>
				{/each}
			</div>
		{/each}
	</div>

	{#if both}
		<label class="mixed">
			<input type="checkbox" checked={!!entries.get(date)?.mixed} onchange={({ currentTarget: { checked } }) => saveEntry(date, (e) => { if (checked) e.mixed = true; else delete e.mixed; })} />
			<span><b>{t('{a} and {b} at the same time', { a: nameOf('elevated'), b: nameOf('depressed') })}</b><small>{t('Such as wired and low at once, and not one after the other.')}</small></span>
		</label>
	{/if}

	<p class="hint" aria-live="polite">
		{#if last && lastLevel !== undefined}
			<i class="dot" style:background="var(--{last.colour}-2)"></i><b>{t(LEVELS[lastLevel])}:</b> {t(last.hints[lastLevel])}
		{:else}
			{t('Pick the strongest it got today.')}
		{/if}
	</p>
	<button class="text add" onclick={() => (adding = true)}>{t('+ Add your own')}</button>
</Fold>
<RowSheet bind:open={adding} />

<style>
	[role='img'] { --size: 26px; }
	.none { position: absolute; top: 4px; right: 44px; }
	.add { display: block; margin: 2px auto -12px; }

	.grid { display: grid; grid-template-columns: 1fr repeat(4, clamp(38px, 12vw, max(48px, 2.2rem))); margin-top: -8px; }
	.grid > div { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
	.grid span { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 0.906rem; line-height: 1.2; }
	.grid b { min-width: 0; font-weight: inherit; overflow-wrap: anywhere; }
	.grid .head span { min-height: 26px; color: var(--muted); font-size: min(0.72rem, 20px); font-weight: 500; }
	.head span + span { justify-content: center; }
	@media (max-width: 340px) { .grid .head span { font-size: 0.64rem; } } /* 'Sedang' and 'Severe' would touch their neighbours */
	@media (max-width: 17em) { /* large text: the name goes above its circles, and 'All none' below the title */
		.none { position: static; margin-top: -12px; }
		.grid { grid-template-columns: repeat(4, 1fr); }
		.grid div > :first-child { grid-column: 1 / -1; }
		.grid .head span { font-size: min(0.72rem, 5.5vw); }
	}
	.grid label { position: relative; display: grid; place-items: center; height: 44px; cursor: pointer; }
	.mixed { display: flex; align-items: center; gap: 12px; min-height: 44px; margin-top: 4px; cursor: pointer; }
	.mixed input { flex: none; width: 22px; height: 22px; margin: 0; accent-color: var(--accent-strong); }
	.mixed :is(b, small) { display: block; line-height: 1.3; }
	.mixed b { font-size: 0.875rem; font-weight: 600; overflow-wrap: anywhere; }
	.mixed small { color: var(--muted); font-size: 0.78rem; }
	:focus-visible + :global(.level) { outline: 2.5px solid var(--accent-text); outline-offset: 2px; }

	.hint .dot { margin-right: 6px; }
</style>
