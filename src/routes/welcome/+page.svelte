<script lang="ts">
	import { goto } from '$app/navigation';
	import Bean from '#lib/Bean.svelte';
	import Conditions from '#lib/Conditions.svelte';
	import { iPhone } from '#lib/install.svelte.ts';
	import InstallCard from '#lib/InstallCard.svelte';
	import { startWith } from '#lib/presets.ts';
	import Languages from '#lib/Languages.svelte';
	import Restore from '#lib/Restore.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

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
	<div class="language"><Languages /></div>
	<div class="bean"><Bean mood={4} /></div>
	<h1>{t('What would you like to keep an eye on?')}</h1>
	<p>{t('Pick any that fit. We\'ll show matching symptoms on each day, and you can change this later in Settings.')}</p>
	<Conditions {picked} ontoggle={(condition) => { picked = picked.includes(condition) ? picked.filter((c) => c !== condition) : [...picked, condition]; }} />
	<section>
		<p>{t('Already have a journal somewhere else?')}</p>
		<Restore fresh={!settings.welcomed && !entries.size && !store.meds.length} onrestored={() => goto('/', { replace: true })} />
	</section>
	<footer><button class="primary" onclick={start}>{t('Start')}</button></footer>
</main>

<style>
	section { margin: 22px 0 8px; }
	section p { margin: 0; }
	.language { margin: 8px auto 0; }
	.bean { flex: none; width: 96px; margin: min(9dvh, 88px) auto 26px; }
	h1 { margin: 0; font-size: 1.44rem; line-height: 1.25; text-align: center; text-wrap: balance; }
	p { margin: 10px 12px 22px; color: var(--muted); font-size: 0.906rem; text-align: center; }
</style>
