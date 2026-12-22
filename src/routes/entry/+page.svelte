<script lang="ts">
	import { page } from '$app/state';
	import Header from '#lib/Header.svelte';
</script>

<main><Header back>{page.url.searchParams.get('date')}</Header></main>

<style>
	main { padding: env(safe-area-inset-top) 16px; }
</style>
