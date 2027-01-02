<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery, SvelteSet } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { goBack } from '#lib/back.ts';
	import Bean from '#lib/Bean.svelte';
	import DailyGoals from '#lib/blocks/DailyGoals.svelte';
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
	import { deleteEntry, entries, isMain, saveBlocks, saveEntry, store } from '#lib/store.svelte.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { themeOf } from '#lib/themes.ts';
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
		if (kind === 'note') return !!(entry.note || entry.title || entry.tags);
		return kind === 'photos' ? entry.photos.length > 0 : entry[kind] !== undefined;
	}
	// A block that was hidden later still shows on days that use it. One the day had when it opened stays, so emptying a note doesn't take its field away.
	const before = $derived.by(() => {
		void date;
		return untrack(() => store.blocks.filter(uses).map((b) => b.id));
	});
	// The rest waits under 'Log more', and stays on the page once it is opened, until another day is.
	const opened = $derived.by(() => {
		void date;
		return new SvelteSet<string>();
	});
	const blocks = $derived(store.blocks.filter((b) => (!b.hidden && (isMain(b) || opened.has(b.id))) || before.includes(b.id) || uses(b)));
	// Two columns on a wide screen. Which blocks go in the second one is decided when the day opens, so no card changes sides while you log, also when another window hides or moves blocks.
	const right = $derived.by(() => {
		void date;
		return untrack(() => {
			const first = blocks[Math.ceil(blocks.length / 2)];
			return new Set(first && store.blocks.slice(store.blocks.indexOf(first)).map(({ id }) => id));
		});
	});
	const rest = $derived(store.blocks.filter((b) => !b.hidden && !blocks.includes(b)));

	async function show(block: Block) {
		opened.add(block.id);
		if (block.collapsed) saveBlocks(store.blocks.map((b) => (b.id === block.id ? { ...b, collapsed: false } : b)));
		await tick();
		const card = document.getElementById(`block-${block.id}`)!;
		card.focus({ preventScroll: true });
		card.scrollIntoView({ behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
	}

	$effect(() => {
		const hash = page.url.hash;
		if (!['#block-note', '#block-meds', '#block-sleep', '#block-dailyGoals'].includes(hash)) return;
		const target = untrack(() => store.blocks.find(b => !b.hidden && '#block-' + b.id === hash));
		if (target) untrack(() => { void show(target); });
	});

	const narrow = new MediaQuery('max-width: 389px'); // "Wednesday, September 30" doesn't fit there
	const title = $derived(narrow.current ? shortDate(date) : longDate(date));
	let deleting = $state(false);

	const rate = (mood: Mood) => saveEntry(date, (e) => { e.mood = e.mood === mood ? undefined : mood; });

	async function remove() {
		if (!await deleteEntry(date)) return; // stay here if the deletion was rejected or could not reach the disk
		deleting = false;
		goBack();
	}
</script>

{#snippet cards(blocks: Block[])}
	{#key date}
		{#each blocks as block (block.id)}
			<div class="block" id="block-{block.id}" tabindex="-1" role="group" aria-label={block.name}>
			{#if block.kind === 'goals'}<Goals {block} {date} />
			{:else if block.kind === 'scales'}<Scales {block} {date} />
			{:else if block.kind === 'sleep'}<Sleep {block} {date} />
			{:else if block.kind === 'exercise'}<Exercise {block} {date} />
			{:else if block.kind === 'steps'}<Steps {block} {date} />
			{:else if block.kind === 'meds'}<Meds {block} {date} />
			{:else if block.kind === 'dailyGoals'}<DailyGoals {block} {date} />
			{:else if block.kind === 'icons'}<Icons {block} {date} />
			{:else if block.kind === 'note'}<Note {block} {date} />
			{:else}<Photos {block} {date} />{/if}
			</div>
		{/each}
	{/key}
{/snippet}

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

	<div class="sides">
	<div>
	<section class="card">
		<h2>{t('How was your day?')}</h2>
		<div class="beans">
			{#each [5, 4, 3, 2, 1] as const as mood (mood)}
				<button aria-label={t(MOODS[mood])} aria-pressed={entry?.mood === mood} onclick={() => rate(mood)}>
					<Bean {mood} off={!!entry?.mood && entry.mood !== mood} />
					{#if !themeOf(settings.beans).faces}<small>{t(MOODS[mood])}</small>{/if}
				</button>
			{/each}
		</div>
	</section>

	{@render cards(blocks.filter(({ id }) => !right.has(id)))}
	</div>
	<div>
	{@render cards(blocks.filter(({ id }) => right.has(id)))}

	{#if rest.length}
		<section class="card">
			<div class="title"><h3>{t('Log more')}</h3></div>
			<div class="rest">{#each rest as block (block.id)}<button onclick={() => show(block)}><Glyph name="plus" size={16} />{block.name}</button>{/each}</div>
		</section>
	{/if}

	</div>
	</div>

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
	.beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; max-width: 420px; margin: 14px auto 0; }
	.beans button { display: grid; align-content: start; gap: 6px; min-width: 0; padding: 0; border: 0; background: none; }
	.beans small { color: var(--muted); font-size: 0.72rem; line-height: 1.15; }
	.beans [aria-pressed='true'] small { color: var(--text); font-weight: 650; }

	.block { display: flow-root; outline: none; }
	h3 { margin: 0; font-size: 0.97rem; font-weight: 650; }
	.rest { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
	.rest button { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; min-height: 44px; padding: 0 14px 0 11px; border: 0; border-radius: 99px; background: var(--soft); color: var(--soft-text); font-size: 0.875rem; font-weight: 550; overflow-wrap: anywhere; text-align: start; }
</style>
