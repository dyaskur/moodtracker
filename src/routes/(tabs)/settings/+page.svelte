<script lang="ts">
	import { dev } from '$app/env';
	import Header from '#lib/Header.svelte';
	import { fillSample } from '#lib/sample.ts';
</script>

<Header>Settings</Header>
<p class="empty">Theme and other choices come in a later version.</p>
{#if dev}<button class="primary" onclick={() => fillSample(120)}>Fill 120 sample days</button>{/if}
