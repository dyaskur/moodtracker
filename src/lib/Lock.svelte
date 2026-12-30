<script lang="ts">
	import Bean from '#lib/Bean.svelte';
	import { lock } from '#lib/lock.svelte.ts';
	import PinPad from '#lib/PinPad.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import { locale, t } from '#lib/text.ts';
	/** Covers the app until the PIN is right. A modal dialog, because it has to lie above any sheet or photo that was open. */
	let dialog: HTMLDialogElement;
	let asked = $state(false);

	const show = () => { if (lock.on && !dialog.open) dialog.showModal(); };
	$effect(() => {
		if (lock.on) show();
		else {
			dialog.close();
			asked = false;
		}
	});
	const ends = $derived(new Date(settings.pinEnds).toLocaleString(locale(), { weekday: 'long', hour: 'numeric', minute: '2-digit' }));
</script>

<!-- Escape and Android's back button close a dialog whatever 'cancel' says, so it opens again. -->
<dialog bind:this={dialog} aria-label={t('Locked')} oncancel={(e) => e.preventDefault()} onclose={show}>
	{#if lock.on}
		<!-- The button that was tapped is gone, so the text takes the focus. Without it, typing the PIN would do nothing. -->
		<div class="bean"><Bean mood={4} /></div>
		<PinPad title={t('Enter your PIN')} onpin={(pin) => (lock.open(pin) ? undefined : t('Wrong PIN. Try again.'))} />
		{#if settings.pinEnds}
			<p tabindex="-1" {@attach (p) => p.focus()}>{t('The PIN goes away on {time}. Open the app after that. Entering the PIN before then keeps it.', { time: ends })}</p>
		{:else if asked}
			<p tabindex="-1" {@attach (p) => p.focus()}>{t('The PIN can be removed, but only after a day. Your journal stays as it is.')}</p>
			<button class="text" onclick={() => lock.forget()}>{t('Remove it in 24 hours')}</button>
		{:else}
			<button class="text" onclick={() => (asked = true)}>{t('Forgot your PIN?')}</button>
		{/if}
	{/if}
</dialog>

<style>
	dialog { --key: var(--card); width: 100vw; height: 100dvh; max-width: none; max-height: none; padding: calc(20px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) calc(20px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left)); border: 0; background: var(--bg); color: var(--text); overflow-y: auto; }
	dialog[open] { display: grid; justify-items: center; align-content: safe center; }
	dialog::backdrop { background: var(--bg); }
	.bean { width: 72px; margin-bottom: 18px; }
	@media (max-height: 480px) { .bean { width: 48px; margin-bottom: 10px; } }
	p { outline: none; max-width: 300px; margin: 18px 0 0; color: var(--muted); font-size: 0.875rem; text-align: center; text-wrap: balance; }
	.text { margin-top: 12px; padding: 0 12px; }
</style>
