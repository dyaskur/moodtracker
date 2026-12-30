<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import TabBar from '#lib/TabBar.svelte';
	import { entries, store } from '#lib/store.svelte.ts';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();

	// '/?log' opens the question at once. The welcome screen and the app icon's menu use it.
	let logging = $state(page.url.searchParams.has('log') && !entries.get(store.today)?.mood);
	onNavigate(() => { logging = false; });
</script>

<main inert={logging}>{@render children()}</main>
<div class="no-print"><TabBar bind:open={logging} /></div>

<style>
	main { padding: env(safe-area-inset-top) var(--pad-right) calc(112px + env(safe-area-inset-bottom)) var(--pad-left); }
	@media print { main { padding: 0; } }
</style>
