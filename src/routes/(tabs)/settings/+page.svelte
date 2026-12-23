<script lang="ts">
	import { dev } from '$app/env';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { fillSample } from '#lib/sample.ts';
	import { store } from '#lib/store.svelte.ts';
</script>

<Header>Settings</Header>
<section class="card">
	<a href="/customize">Customize blocks <span><Glyph name="right" size={18} /></span></a>
	<a href="/medications">Medications <span>{store.meds.filter((m) => !m.until).length || ''}<Glyph name="right" size={18} /></span></a>
</section>
<p class="empty">Theme and other choices come in a later version.</p>
{#if dev}<button class="primary" onclick={() => fillSample(120)}>Fill 120 sample days</button>{/if}

<style>
	.card { padding: 4px 16px; }
	a { display: flex; justify-content: space-between; align-items: center; min-height: 48px; color: inherit; font-size: 0.97rem; text-decoration: none; }
	span { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: 0.875rem; }
</style>
