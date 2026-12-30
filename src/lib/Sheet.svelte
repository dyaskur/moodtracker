<script lang="ts">
	import type { Snippet } from 'svelte';
	let { open = $bindable(false), title, children }: { open?: boolean; title: string; children: Snippet } = $props();
	let dialog: HTMLDialogElement;

	$effect(() => {
		if (open) {
			dialog.showModal();
			dialog.querySelector('h2')!.focus(); // or the first button gets the focus, and iPhones draw a ring around it
		} else dialog.close();
	});
</script>

<!-- A native dialog traps focus, closes on Escape and closes on Android's back button. A tap outside closes it too. -->
<dialog bind:this={dialog} aria-label={title} onclose={() => (open = false)} onclick={(e) => { if (e.target === dialog) dialog.close(); }}>
	{#if open}
		<div>
			<h2 tabindex="-1">{title}</h2>
			{@render children()}
		</div>
	{/if}
</dialog>

<style>
	dialog { width: min(100% - env(safe-area-inset-left) - env(safe-area-inset-right), 480px); max-width: none; max-height: 85dvh; margin: auto auto 0; padding: 0; border: 0; border-radius: 22px 22px 0 0; background: var(--card); color: var(--text); overflow-y: auto; overscroll-behavior: contain; }
	@media (min-width: 44em) { dialog { margin: auto; border-radius: 22px; } } /* in the middle of a tablet */
	dialog[open] { animation: up 0.2s ease-out; }
	dialog::backdrop { background: #0006; }
	div { padding: 20px 16px calc(20px + env(safe-area-inset-bottom)); }
	div > :global(p) { margin: 0 0 16px; text-align: center; text-wrap: balance; }
	h2 { margin: 0 0 12px; outline: none; font-size: 1rem; text-align: center; overflow-wrap: anywhere; }
	@keyframes up { from { transform: translateY(40%); opacity: 0; } }
</style>
