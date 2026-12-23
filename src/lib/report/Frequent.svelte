<script lang="ts">
	import type { Entry } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Boxes from '#lib/report/Boxes.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { topIcons } from '#lib/stats.ts';
	let { days }: { days: Entry[] } = $props();

	const icons = $derived(topIcons(days));
	let open = $state(false);
</script>

{#snippet times({ count }: { count: number })}×{count}{/snippet}

<section class="card">
	<div class="title">
		<h2>Frequently Recorded</h2>
		{#if icons.length > 3}<button class="no-print" onclick={() => (open = true)}>More <Glyph name="right" size={16} /></button>{/if}
	</div>
	{#if icons.length}
		<Boxes list={icons.slice(0, 3)} children={times} />
	{:else}
		<p class="hint">Log an icon to see what comes up most.</p>
	{/if}
</section>
<Sheet bind:open title="Frequently Recorded"><Boxes list={icons} children={times} /></Sheet>

<style>
	button { display: flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; color: var(--muted); font-size: 0.81rem; font-weight: 600; }
</style>
