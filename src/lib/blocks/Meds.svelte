<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { currentOn, doses, logMed, plan } from '#lib/meds.ts';
	import { entries, saveEntry, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const logged = $derived(entries.get(date)?.meds);
	const total = $derived(doses(logged ?? {}));
	// A logged day keeps the dose it was logged with, also when the list changed later.
	const rows = $derived(
		store.meds
			.filter((med) => logged?.[med.id] || currentOn(med, date))
			.map((med) => ({ med, ...(logged?.[med.id] ?? { dose: med.dose, taken: 0, of: med.perDay }) }))
	);
	const left = $derived(rows.filter(({ taken, of }) => taken < of));
</script>

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		{#if left.length}<button class="text" onclick={() => { for (const { med, of } of left) logMed(date, med, of); }}>{t('Take all')}</button>{/if}
	</div>

	{#each rows as { med, dose, taken, of } (med.id)}
		<div class="med">
			<img src="/icons/pill.svg" alt="" />
			<div><b>{med.name}</b><small>{plan(dose, of)}</small></div>
			<span>
				{#each { length: of }, i}
					<button
						class="dose" aria-label={t('{name}, dose {n} of {of}', { name: med.name, n: i + 1, of })} aria-pressed={i < taken}
						onclick={() => logMed(date, med, taken === i + 1 ? i : i + 1)}
					><i><Glyph name="tick" /></i></button>
				{:else}
					<button aria-label={t('One less {name}', { name: med.name })} disabled={!taken} onclick={() => logMed(date, med, taken - 1)}><i><Glyph name="minus" size={16} /></i></button>
					<output>{taken}</output>
					<button aria-label={t('One more {name}', { name: med.name })} onclick={() => logMed(date, med, taken + 1)}><i><Glyph name="plus" size={16} /></i></button>
				{/each}
			</span>
		</div>
	{:else}
		<a class="soft" href="/medications">{t('Add a medication')}</a>
	{/each}

	{#if logged}
		<footer>
			{total.of ? t('{n} of {of} doses taken', { n: total.taken, of: total.of }) : t('Taken as needed')}
			<button class="text" onclick={() => saveEntry(date, (e) => { delete e.meds; })}>{t('Clear')}</button>
		</footer>
	{/if}
</section>

<style>
	.med { flex-wrap: wrap; } /* the doses go below a name that is too long to sit next to them */
	.med div { flex: 1 1 auto; max-width: calc(100% - 44px); }
	span { display: flex; align-items: center; margin: 0 -5px 0 auto; }
	span button { display: grid; place-items: center; width: 42px; height: 44px; padding: 0; border: 0; background: none; color: var(--muted); }
	span button:disabled { opacity: 0.4; cursor: default; }
	i { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--tile); }
	output { min-width: 20px; font-weight: 600; text-align: center; }
	.dose i { border: 2px solid var(--faint); background: none; color: transparent; }
	.dose i :global(svg) { stroke-width: 3; }
	.dose[aria-pressed='true'] i { border-color: var(--accent-strong); background: var(--accent-strong); color: #fff; }

	footer { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--muted); font-size: 0.81rem; }
	footer button { margin: -12px 0; }
</style>
