<script lang="ts">
	import { registerPlugin } from '@capacitor/core';
	import Glyph from './Glyph.svelte';
	import Sheet from './Sheet.svelte';
	import { t } from './text.ts';

	const HomeWidget = registerPlugin<{ add(): Promise<{ asked: boolean }>; openSettings(): Promise<void> }>('HomeWidget');
	let open = $state(false);
	let result = $state<'asked' | 'refused'>();

	async function add() {
		result = undefined;
		try { result = (await HomeWidget.add()).asked ? 'asked' : 'refused'; } catch { result = 'refused'; }
	}
</script>

<section class="card">
	<button onclick={() => { result = undefined; open = true; }}>{t('Home Screen widget')} <span><Glyph name="right" size={18} /></span></button>
</section>

<Sheet bind:open title={t('Home Screen widget')}>
	<p>{t('Check in from your Home Screen by tapping a bean.')}</p>
	<button class="primary" onclick={add}>{t('Add widget')}</button>
	{#if result}
		<p role="status">{t(result === 'asked'
			? 'Confirm when your phone asks, then look on your Home Screen.'
			: "Your Home Screen app doesn't let apps add widgets. Hold an empty area of the Home Screen, then choose Widgets and MoodTracker.")}</p>
		{#if result === 'asked'}
			<p>{t('Nothing happened? On Xiaomi, Redmi and POCO phones, open the app settings, choose Other permissions, allow Home screen shortcuts, then try again.')}</p>
			<button class="quiet" onclick={() => HomeWidget.openSettings()}>{t('Open app settings')}</button>
		{/if}
	{/if}
</Sheet>

<style>
	.card { padding: 4px 16px; }
	.card button { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 52px; padding: 0; border: 0; background: none; color: inherit; font-size: 0.97rem; text-align: start; }
	span { color: var(--muted); }
</style>
