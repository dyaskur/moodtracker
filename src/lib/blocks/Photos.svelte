<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Photo from '#lib/Photo.svelte';
	import { addPhoto, FULL, MAX_PHOTOS, removePhoto, shrink } from '#lib/photos.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries } from '#lib/store.svelte.ts';
	import { t, type Text } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const photos = $derived(entries.get(date)?.photos ?? []);
	let adding = $state(0); // how many are still being made smaller
	let message = $state<Text>();
	let viewer: HTMLDialogElement;
	let viewing = $state('');
	let removing = $state(''); // the photo that the sheet asks about

	async function add(input: HTMLInputElement) {
		const day = date; // the person can go to another day before all are done, or delete this one
		const picked = performance.now();
		const files = [...input.files!];
		input.value = ''; // or picking the same picture again would do nothing
		const fitting = files.slice(0, MAX_PHOTOS - photos.length - adding);
		message = files.length > fitting.length ? FULL : undefined;
		adding += fitting.length;
		for (const file of fitting) {
			const jpeg = await shrink(file).catch(() => undefined);
			adding--; // together with the next line, so that it never counts twice
			message = (jpeg ? await addPhoto(day, jpeg, picked) : "That picture can't be opened.") ?? message;
		}
	}

	function view(id: string) {
		viewing = id;
		viewer.showModal();
	}
	function remove() {
		removePhoto(date, removing);
		removing = '';
	}
</script>

<section class="card">
	<div class="title">
		<h2>{block.name}</h2>
		<input id="add-photos" class="visually-hidden" type="file" accept="image/*" multiple aria-label={t('Add photos')} disabled={photos.length + adding >= MAX_PHOTOS} onchange={(e) => add(e.currentTarget)} />
		{#if photos.length + adding < MAX_PHOTOS}<label class="plus" for="add-photos"><Glyph name="plus" size={24} /></label>{/if}
	</div>
	<div class="photos">
		{#each { length: MAX_PHOTOS }, i}
			{const id = $derived(photos[i])}
			{#if id}
				<div>
					<button aria-label={t('Open photo {n}', { n: i + 1 })} onclick={() => view(id)}><Photo {id} /></button>
					<button class="clear" aria-label={t('Remove photo {n}', { n: i + 1 })} onclick={() => (removing = id)}><Glyph name="close" /></button>
				</div>
			{:else}
				<label for="add-photos" class={{ adding: i < photos.length + adding }}></label>
			{/if}
		{/each}
	</div>
	{#if message}<p class="hint" role="status">{t(message)}</p>{/if}
</section>

<!-- A tap anywhere closes it, and so do Escape and Android's back button. -->
<dialog bind:this={viewer} aria-label={t('Photo')} onclick={() => viewer.close()} onclose={() => (viewing = '')}>
	{#if viewing}<Photo id={viewing} /><button aria-label={t('Close')}><Glyph name="close" size={26} /></button>{/if}
</dialog>

<Sheet bind:open={() => !!removing, () => (removing = '')} title={t('Remove this photo?')}>
	<p>{t('If you took it inside this app, there is no other copy.')}</p>
	<button class="primary danger" onclick={remove}>{t('Remove')}</button>
	<button class="quiet" onclick={() => (removing = '')}>{t('Keep it')}</button>
</Sheet>

<style>
	label { cursor: pointer; }
	:focus-visible + label { outline: 2.5px solid var(--accent-text); border-radius: 12px; }

	.photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
	.photos > * { position: relative; aspect-ratio: 1; border-radius: 12px; background: var(--tile); overflow: hidden; }
	.photos button:first-child { display: block; width: 100%; height: 100%; padding: 0; border: 0; border-radius: inherit; background: none; }
	.photos .clear { position: absolute; top: 0; right: 0; place-items: start end; padding: 6px; }
	.photos .clear :global(svg) { background: #0008; color: #fff; }
	.adding { animation: pulse 0.8s ease-in-out infinite alternate; }
	@keyframes pulse { to { opacity: 0.45; } }

	dialog { --fit: contain; width: 100vw; height: 100dvh; max-width: none; max-height: none; padding: 0; border: 0; background: #000; }
	dialog button { position: absolute; top: calc(8px + env(safe-area-inset-top)); right: calc(8px + env(safe-area-inset-right)); display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: #0008; color: #fff; }
</style>
