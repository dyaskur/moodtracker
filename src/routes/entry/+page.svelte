<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { goBack } from '#lib/back.ts';
	import Bean from '#lib/Bean.svelte';
	import Icons from '#lib/blocks/Icons.svelte';
	import Meds from '#lib/blocks/Meds.svelte';
	import Note from '#lib/blocks/Note.svelte';
	import Photos from '#lib/blocks/Photos.svelte';
	import Scales from '#lib/blocks/Scales.svelte';
	import Sleep from '#lib/blocks/Sleep.svelte';
	import { fromKey, longDate, shortDate, toKey } from '#lib/dates.ts';
	import { MOODS, type Mood } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { deleteEntry, entries, saveEntry, store } from '#lib/store.svelte.ts';

	// A missing, broken or future date shows today.
	const asked = $derived(page.url.searchParams.get('date') ?? '');
	const date = $derived(asked.length === 10 && toKey(fromKey(asked)) === asked && asked <= store.today ? asked : store.today);
	const entry = $derived(entries.get(date));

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

<main>
	<Header back>
		<label class="date">
			{title} <Glyph name="down" size={16} />
			<input
				type="date" aria-label="Change the day" value={date} max={store.today}
				onclick={(e) => e.currentTarget.showPicker()}
				onchange={(e) => goto(`/entry?date=${e.currentTarget.value || store.today}`, { replace: true })}
			/>
		</label>
	</Header>

	<section class="card">
		<h2>How was your day?</h2>
		<div class="beans">
			{#each [5, 4, 3, 2, 1] as const as mood (mood)}
				<button aria-label={MOODS[mood]} aria-pressed={entry?.mood === mood} onclick={() => rate(mood)}>
					<Bean {mood} off={!!entry?.mood && entry.mood !== mood} />
				</button>
			{/each}
		</div>
	</section>

	{#key date}
		{#each store.blocks.filter((b) => !b.hidden) as block (block.id)}
			{#if block.kind === 'scales'}<Scales {block} {date} />
			{:else if block.kind === 'sleep'}<Sleep {block} {date} />
			{:else if block.kind === 'meds'}<Meds {block} {date} />
			{:else if block.kind === 'icons'}<Icons {block} {date} />
			{:else if block.kind === 'note'}<Note {block} {date} />
			{:else}<Photos {block} {date} />{/if}
		{/each}
	{/key}

	{#if entry}<button class="quiet" onclick={() => (deleting = true)}>Delete this day</button>{/if}
	<footer><button class="primary" onclick={goBack}>Done</button></footer>
</main>

<Sheet bind:open={deleting} title="Delete this day?">
	<p>Everything logged on {longDate(date)} will be gone.</p>
	<button class="primary danger" onclick={remove}>Delete</button>
	<button class="quiet" onclick={() => (deleting = false)}>Keep it</button>
</Sheet>

<style>
	main { display: flex; flex-direction: column; min-height: 100dvh; padding: env(safe-area-inset-top) 16px 0; }
	.date { position: relative; display: inline-flex; align-items: center; gap: 4px; min-height: 44px; }
	.date input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }

	h2 { margin: 0; font-size: 1rem; font-weight: 600; text-align: center; }
	.beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-top: 14px; }
	.beans button { padding: 0; border: 0; background: none; }

	footer { position: sticky; bottom: 0; margin: auto -16px 0; padding: 20px 16px calc(16px + env(safe-area-inset-bottom)); background: linear-gradient(#0000, var(--bg) 26%); }
</style>
