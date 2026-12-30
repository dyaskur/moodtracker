<script lang="ts">
	import { imageType } from './image-type.ts';
	import { liveQuery } from 'dexie';
	import { db } from '#lib/db.ts';
	import { t } from '#lib/text.ts';
	/** Fills its parent. Set --fit to 'contain' to show the whole picture. */
	let { id, alt = t('Photo') }: { id: string; alt?: string } = $props();
	let src = $state('');

	$effect(() => {
		let url = '';
		// A new photo is on the day a moment before it is on the disk, so this waits for it.
		const reading = liveQuery(() => db.photos.get(id)).subscribe((photo) => {
			if (photo && !url) src = url = URL.createObjectURL(new Blob([photo.jpeg], { type: imageType(new Uint8Array(photo.jpeg)) }));
		});
		return () => {
			reading.unsubscribe();
			URL.revokeObjectURL(url);
		};
	});
</script>

{#if src}<img {src} {alt} />{/if}

<style>
	img { display: block; width: 100%; height: 100%; object-fit: var(--fit, cover); border-radius: inherit; }
</style>
