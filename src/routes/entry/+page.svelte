<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { goBack } from '#lib/back.ts';
	import Bean from '#lib/Bean.svelte';
	import Exercise from '#lib/blocks/Exercise.svelte';
	import Goals from '#lib/blocks/Goals.svelte';
	import Icons from '#lib/blocks/Icons.svelte';
	import Meds from '#lib/blocks/Meds.svelte';
	import Note from '#lib/blocks/Note.svelte';
	import Photos from '#lib/blocks/Photos.svelte';
	import Scales from '#lib/blocks/Scales.svelte';
	import Sleep from '#lib/blocks/Sleep.svelte';
	import Steps from '#lib/blocks/Steps.svelte';
	import { fromKey, longDate, shortDate, toKey } from '#lib/dates.ts';
	import { MOODS, type Block, type Mood } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { deleteEntry, entries, saveEntry, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	// A missing, broken or future date shows today.
	const asked = $derived(page.url.searchParams.get('date') ?? '');
	const date = $derived(asked.length === 10 && toKey(fromKey(asked)) === asked && asked <= store.today ? asked : store.today);
	const entry = $derived(entries.get(date));

	/** Whether the day has something in this block. */
	function uses({ kind, icons }: Block) {
		if (!entry || kind === 'goals') return false;
		if (kind === 'icons') return icons.some(({ id }) => entry.icons.includes(id));
		if (kind === 'scales') return Object.keys(entry.scales).length > 0;
		return kind === 'note' || kind === 'photos' ? entry[kind].length > 0 : entry[kind] !== undefined;
	}
	// A block that was hidden later still shows on days that use it. One the day had when it opened stays, so emptying a note doesn't take its field away.
	const before = $derived.by(() => {
		void date;
		return untrack(() => store.blocks.filter(uses).map((b) => b.id));
	});
	const blocks = $derived(store.blocks.filter((b) => !b.hidden || before.includes(b.id) || uses(b)));

	const narrow = new MediaQuery('max-width: 389px'); // "Wednesday, September 30" doesn't fit there
	const title = $derived(narrow.current ? shortDate(date) : longDate(date));
	let deleting = $state(false);

	const rate = (mood: Mood) => saveEntry(date, (e) => { e.mood = e.mood === mood ? undefined : mood; });

	async function remove() {
		deleting = false;
		await deleteEntry(date); // going back can leave the document, and then the browser cancels a deletion that is still running
		goBack();
	}
</script>

<main class="with-button">
	<Header back>
		<label class="date">
			{title} <Glyph name="down" size={16} />
			<input
				type="date" aria-label={t('Change the day')} value={date} max={store.today}
				onclick={(e) => e.currentTarget.showPicker()}
				onchange={(e) => goto(`/entry?date=${e.currentTarget.value || store.today}`, { replace: true })}
			/>
		</label>
		{#snippet right()}<a class="gear" href="/customize" aria-label={t('Customize')}><Glyph name="gear" size={23} /></a>{/snippet}
	</Header>

	<section class="card">
		<h2>{t('How was your day?')}</h2>
		<div class="beans">
			{#each [5, 4, 3, 2, 1] as const as mood (mood)}
				<button aria-label={t(MOODS[mood])} aria-pressed={entry?.mood === mood} onclick={() => rate(mood)}>
					<Bean {mood} off={!!entry?.mood && entry.mood !== mood} />
				</button>
			{/each}
		</div>
	</section>

	{#key date}
		{#each blocks as block (block.id)}
			{#if block.kind === 'goals'}<Goals {block} {date} />
			{:else if block.kind === 'scales'}<Scales {block} {date} />
			{:else if block.kind === 'sleep'}<Sleep {block} {date} />
			{:else if block.kind === 'exercise'}<Exercise {block} {date} />
			{:else if block.kind === 'steps'}<Steps {block} {date} />
			{:else if block.kind === 'meds'}<Meds {block} {date} />
			{:else if block.kind === 'icons'}<Icons {block} {date} />
			{:else if block.kind === 'note'}<Note {block} {date} />
			{:else}<Photos {block} {date} />{/if}
		{/each}
	{/key}

	{#if entry}<button class="quiet" onclick={() => (deleting = true)}>{t('Delete this day')}</button>{/if}
	<footer><button class="primary" onclick={goBack}>{t('Done')}</button></footer>
</main>

<Sheet bind:open={deleting} title={t('Delete this day?')}>
	<p>{t('Everything logged on {date} will be gone.', { date: longDate(date) })}</p>
	<button class="primary danger" onclick={remove}>{t('Delete')}</button>
	<button class="quiet" onclick={() => (deleting = false)}>{t('Keep it')}</button>
</Sheet>

<style>
	.date { position: relative; display: inline-flex; align-items: center; gap: 4px; min-height: 44px; }
	.date input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }

	.gear { display: grid; place-items: center end; width: 44px; height: 44px; color: var(--muted); }

	h2 { margin: 0; font-size: 1rem; font-weight: 600; text-align: center; }
	.beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-top: 14px; }
	.beans button { padding: 0; border: 0; background: none; }
</style>
