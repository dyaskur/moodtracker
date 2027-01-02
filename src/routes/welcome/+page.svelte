<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Bean from '#lib/Bean.svelte';
	import Conditions from '#lib/Conditions.svelte';
	import GoogleButton from '#lib/GoogleButton.svelte';
	import { iPhone } from '#lib/install.svelte.ts';
	import InstallCard from '#lib/InstallCard.svelte';
	import { startWith } from '#lib/presets.ts';
	import Languages from '#lib/Languages.svelte';
	import Restore from '#lib/Restore.svelte';
	import { cloudAvailable } from '#lib/sync.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';

	let picked = $state<string[]>([]);
	let choosing = $state(page.url.searchParams.has('offline'));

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
	{#if !choosing}
		<h1>{t('Welcome to StarMood')}</h1>
		<p>{t('A little space for your mood and everyday moments.')}</p>
		<div class="choices">
			{#if cloudAvailable}
				<GoogleButton look="primary" />
				<p>{t('Sign in to bring your synced journal to this device.')}</p>
			{/if}
			<button class="soft" onclick={() => choosing = true}>{t('Continue without an account')}</button>
			<p>{t('No registration needed. Your journal works offline.')}</p>
		</div>
		<section>
			<p>{t('Already have a journal somewhere else?')}</p>
			<Restore fresh={!settings.welcomed && !entries.size && !store.meds.length} onrestored={() => goto('/', { replace: true })} />
		</section>
	{:else}
		<h1>{t('What would you like to keep an eye on?')}</h1>
		<p>{t('Pick any that fit. We\'ll show matching symptoms on each day, and you can change this later in Settings.')}</p>
		<Conditions {picked} ontoggle={(condition) => { picked = picked.includes(condition) ? picked.filter((c) => c !== condition) : [...picked, condition]; }} />
		<button class="back quiet" onclick={() => choosing = false}>{t('Back')}</button>
	{/if}
	{#if choosing}<footer><button class="primary" onclick={start}>{t('Start')}</button></footer>{/if}
</main>

<style>
	section { margin: 22px 0 8px; }
	section p { margin: 0; }
	.language { margin: 8px auto 0; }
	.bean { flex: none; width: 96px; margin: min(9dvh, 88px) auto 26px; }
	.choices { width: 100%; max-width: 380px; margin: 26px auto; }
	.choices :global(:is(a, button)) { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 52px; text-decoration: none; }
	.choices p { margin: 8px 10px 22px; }
	.back { margin: 12px auto 0; display: block; }
	h1 { margin: 0; font-size: 1.44rem; line-height: 1.25; text-align: center; text-wrap: balance; }
	p { margin: 10px 12px 22px; color: var(--muted); font-size: 0.906rem; text-align: center; }
</style>
