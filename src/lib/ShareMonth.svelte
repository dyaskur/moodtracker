<script lang="ts">
	import { monthName } from '#lib/dates.ts';
	import FileButtons from '#lib/FileButtons.svelte';
	import { monthPicture } from '#lib/picture.ts';
	import { t } from '#lib/text.ts';
	/** Put this inside a Sheet, so the picture is drawn when it opens. */
	let { month }: { month: string } = $props();

	let picture = $state.raw<File>();
	let src = $state('');
	let failed = $state(false);
	$effect(() => {
		let url = '';
		let left = false;
		picture = undefined; // the month changes when the app stays open past its last night
		src = '';
		failed = false;
		monthPicture(month).then((file) => {
			if (left) return;
			picture = file;
			src = url = URL.createObjectURL(file);
		}).catch((error) => {
			console.error(error);
			failed = !left;
		});
		return () => {
			left = true;
			URL.revokeObjectURL(url);
		};
	});
</script>

<div>{#if src}<img {src} alt={t('{month} in beans', { month: monthName(`${month}-01`) })} />{/if}</div>
{#if picture}<FileButtons file={picture} />{:else if failed}<p role="alert">{t("That didn't work. Close other apps, then try again.")}</p>{/if}

<style>
	div { width: min(76%, 45dvh); margin: 0 auto 16px; aspect-ratio: 480 / 660; border-radius: 14px; background: var(--tile); box-shadow: 0 2px 14px #0002; overflow: hidden; }
	img { display: block; width: 100%; }
</style>
