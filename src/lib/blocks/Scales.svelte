<script lang="ts">
	import { untrack } from 'svelte';
	import Fold from '#lib/blocks/Fold.svelte';
	import type { Block, Level as Step, Scale } from '#lib/db.ts';
	import Level from '#lib/Level.svelte';
	import { LEVELS, SCALES } from '#lib/levels.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const levels = $derived(entries.get(date)?.scales ?? {});
	// A scale that was switched off later still shows on days that use it, like a hidden icon.
	const before = untrack(() => levels); // it stays after that, or the next row moves under the finger of a double tap
	const scales = $derived((Object.keys(SCALES) as Scale[]).filter((scale) => settings.scales.includes(scale) || before[scale] !== undefined || levels[scale] !== undefined));
	let last = $state<Scale>(); // the row tapped last; the line under the grid explains its level
	const lastLevel = $derived(last && levels[last]);

	/** Without a level, or with the one that is already set, the row goes back to 'not logged'. */
	function set(scale: Scale, level?: Step) {
		last = scale;
		saveEntry(date, (e) => {
			if (level === undefined || level === e.scales[scale]) delete e.scales[scale];
			else e.scales[scale] = level;
		});
	}

	const allNone = () => saveEntry(date, (e) => { for (const scale of settings.scales) e.scales[scale] = 0; });
</script>

<Fold {block}>
	{#snippet logged()}
		{#each scales as scale (scale)}
			{const level = $derived(levels[scale])}
			{#if level !== undefined}<i role="img" aria-label="{SCALES[scale].label} {LEVELS[level]}"><Level {scale} {level} /></i>{/if}
		{/each}
	{/snippet}

	{#if !Object.keys(levels).length}<button class="text" onclick={allNone}>All none</button>{/if}

	<div class="grid">
		<div class="head" aria-hidden="true"><span>Strongest today</span><span>None</span><span>Mild</span><span>Mod.</span><span>Severe</span></div>
		{#each scales as scale (scale)}
			<div role="radiogroup" aria-label={SCALES[scale].label}>
				<span><i class="dot" style:background="var(--{scale}-2)"></i>{SCALES[scale].label}</span>
				{#each [0, 1, 2, 3] as const as level (level)}
					{const on = $derived(levels[scale] === level)}
					<label>
						<!-- 'click' and not 'change', because only 'click' also reports a tap on the level that is already set. -->
						<input
							class="visually-hidden" type="radio" name={scale} aria-label={LEVELS[level]} checked={on}
							onclick={() => set(scale, level)}
							onkeydown={(e) => { if (e.key === 'Backspace') { e.preventDefault(); set(scale); } }}
						/>
						<Level {scale} {level} {on} />
					</label>
				{/each}
			</div>
		{/each}
	</div>

	<p class="hint" aria-live="polite">
		{#if last && lastLevel !== undefined}
			<i class="dot" style:background="var(--{last}-2)"></i><b>{LEVELS[lastLevel]}:</b> {SCALES[last].hints[lastLevel]}
		{:else}
			Pick the strongest it got today.
		{/if}
	</p>
</Fold>

<style>
	[role='img'] { --size: 26px; }
	button { position: absolute; top: 4px; right: 44px; }

	.grid { display: grid; grid-template-columns: minmax(max-content, 1fr) repeat(4, minmax(34px, 48px)); margin-top: -8px; }
	.grid > div { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
	.grid span { display: flex; align-items: center; gap: 8px; font-size: 0.906rem; }
	.grid .head span { min-height: 26px; color: var(--muted); font-size: 0.72rem; font-weight: 500; }
	.head span + span { justify-content: center; }
	@media (max-width: 17em) { /* large text: the name goes above its circles */
		.grid { grid-template-columns: repeat(4, 1fr); }
		.grid div > :first-child { grid-column: 1 / -1; }
		.grid .head span { font-size: min(0.72rem, 5.5vw); }
	}
	label { position: relative; display: grid; place-items: center; height: 44px; cursor: pointer; }
	:focus-visible + :global(.level) { outline: 2.5px solid var(--accent-text); outline-offset: 2px; }

	.hint .dot { margin-right: 6px; }
</style>
