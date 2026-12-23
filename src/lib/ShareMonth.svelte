<script lang="ts">
	import { monthName } from '#lib/dates.ts';
	import FileButtons from '#lib/FileButtons.svelte';
	import { monthPicture } from '#lib/picture.ts';
	/** Put this inside a Sheet, so the picture is drawn when it opens. */
	let { month }: { month: string } = $props();

	let picture = $state.raw<File>();
	let src = $state('');
	$effect(() => {
		let url = '';
		let left = false;
		monthPicture(month).then((file) => {
			if (left) return;
			picture = file;
			src = url = URL.createObjectURL(file);
		});
		return () => {
			left = true;
			URL.revokeObjectURL(url);
		};
	});
</script>

<div>{#if src}<img {src} alt="{monthName(`${month}-01`)} in beans" />{/if}</div>
{#if picture}<FileButtons file={picture} />{/if}

<style>
	div { width: min(76%, 45dvh); margin: 0 auto 16px; aspect-ratio: 480 / 660; border-radius: 14px; background: var(--tile); box-shadow: 0 2px 14px #0002; overflow: hidden; }
	img { display: block; width: 100%; }
</style>
