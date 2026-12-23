<script lang="ts">
	import { canShare, download, share } from '#lib/files.ts';
	import { iPhone } from '#lib/install.svelte.ts';
	import { t } from '#lib/text.ts';
	/** Hands a finished file to the person. It has to exist before the tap, because a browser only shares within a moment after one. */
	let { file, onsaved }: { file: File; onsaved?: () => void } = $props();

	const sharing = $derived(canShare(file));
	let refused = $state(false);

	async function pass() {
		try {
			if (await share(file)) onsaved?.();
		} catch {
			refused = true;
		}
	}
</script>

{#if sharing}<button class="primary" onclick={pass}>{t(iPhone ? 'Share or save' : 'Share')}</button>{/if}
<!-- In an iPhone's Home Screen app a download opens a preview without a way back, so there saving is part of the share menu. -->
{#if !sharing || !iPhone || refused}<button class={sharing ? 'soft' : 'primary'} onclick={() => { download(file); onsaved?.(); }}>{t('Save to this device')}</button>{/if}
{#if refused}<p class="hint" role="status">{t("This browser didn't share it. Try to save it instead.")}</p>{/if}
