<script lang="ts">
	import { db } from '#lib/db.ts';
	/** Fills its parent. Set --fit to 'contain' to show the whole picture. */
	let { id, alt = 'Photo' }: { id: string; alt?: string } = $props();
	let src = $state('');

	$effect(() => {
		let url = '';
		let gone = false;
		db.photos.get(id).then((photo) => {
			if (photo && !gone) src = url = URL.createObjectURL(new Blob([photo.jpeg], { type: 'image/jpeg' }));
		});
		return () => {
			gone = true;
			URL.revokeObjectURL(url);
		};
	});
</script>

{#if src}<img {src} {alt} />{/if}

<style>
	img { display: block; width: 100%; height: 100%; object-fit: var(--fit, cover); border-radius: inherit; }
</style>
