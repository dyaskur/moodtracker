<script lang="ts">
	import { store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	/** Covers the app in every window while a backup is restored. A modal dialog, because a sheet can be open below it. */
	let dialog: HTMLDialogElement;

	const show = () => { if (store.restoringBackup && !dialog.open) dialog.showModal(); };
	$effect(() => {
		if (store.restoringBackup) show();
		else dialog.close();
	});
</script>

<!-- Escape and Android's back button close a dialog whatever 'cancel' says, so it opens again. -->
<dialog bind:this={dialog} aria-label={t('Restoring')} oncancel={(e) => e.preventDefault()} onclose={show}>
	<p role="status">{t('Restoring a backup. One moment…')}</p>
</dialog>

<style>
	dialog { max-width: min(300px, calc(100% - 32px)); padding: 22px; border: 0; border-radius: 22px; outline: none; background: var(--card); color: var(--text); text-align: center; }
	dialog::backdrop { background: #0006; }
	p { margin: 0; }
</style>
