<script lang="ts">
	import { goto } from '$app/navigation';
	import Bean from '#lib/Bean.svelte';
	import Conditions from '#lib/Conditions.svelte';
	import { iPhone } from '#lib/install.svelte.ts';
	import InstallCard from '#lib/InstallCard.svelte';
	import { startWith } from '#lib/presets.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries } from '#lib/store.svelte.ts';

	let picked = $state<string[]>([]);

	async function start() {
		if (!settings.welcomed && !entries.size) { // or another window was first, and this would undo its choices
			settings.conditions = picked;
			settings.welcomed = true;
			await startWith(picked);
		}
		goto('/?log', { replace: true });
	}
</script>

<main class="with-button">
	{#if iPhone}<InstallCard />{/if}
	<div><Bean mood={4} /></div>
	<h1>What would you like to keep an eye on?</h1>
	<p>Pick any that fit. This chooses the symptoms you see first, and you can change it later.</p>
	<Conditions {picked} ontoggle={(condition) => { picked = picked.includes(condition) ? picked.filter((c) => c !== condition) : [...picked, condition]; }} />
	<footer><button class="primary" onclick={start}>Start</button></footer>
</main>

<style>
	div { flex: none; width: 96px; margin: min(9dvh, 88px) auto 26px; }
	h1 { margin: 0; font-size: 1.44rem; line-height: 1.25; text-align: center; text-wrap: balance; }
	p { margin: 10px 12px 22px; color: var(--muted); font-size: 0.906rem; text-align: center; }
</style>
