<script lang="ts">
	import type { Snippet } from 'svelte';
	import Spinner from './Spinner.svelte';
	/** A button that shows that it is working. Without that, a slow connection looks like an app that hangs. */
	let { look, busy = false, disabled = false, danger = false, onclick, children }: {
		look: 'primary' | 'soft' | 'quiet'; busy?: boolean; disabled?: boolean; danger?: boolean; onclick: () => void; children: Snippet;
	} = $props();
</script>

<button class={[look, { danger, off: disabled && !busy }]} aria-busy={busy} disabled={busy || disabled} {onclick}>
	{#if busy}<Spinner />{/if}<span>{@render children()}</span>
</button>

<style>
	button { display: flex; align-items: center; justify-content: center; gap: 10px; transition: opacity 0.2s; }
	.off { opacity: 0.5; cursor: default; } /* not :disabled, which also matches for the moment that new days come in */
</style>
