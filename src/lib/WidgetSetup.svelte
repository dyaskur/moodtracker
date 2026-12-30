<script lang="ts">
	import Glyph from './Glyph.svelte';
	import { canPinWidget, HomeWidget } from './home-widget.ts';
	import Sheet from './Sheet.svelte';
	import { settings } from './settings.svelte.ts';
	import { showsMood } from './widget.ts';
	import { t } from './text.ts';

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

<!-- The texts with <b> are our own, so {@html} is safe. -->
<Sheet bind:open title={t('Home Screen widget')}>
	<p>{t('Check in from your Home Screen by tapping a bean.')}</p>
	<label>{t("Show today's mood")} <input type="checkbox" role="switch" checked={showsMood(settings)} onchange={(e) => { settings.widgetMood = e.currentTarget.checked; }} /></label>
	<p class="note">{t(showsMood(settings) ? 'Anyone who sees your Home Screen can see it, even with a PIN lock.' : 'The widget only says that you logged today.')}</p>
	{#if canPinWidget}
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
	{:else}
		<ol>
			<li><span>{t('Hold an empty area of your Home Screen until the apps jiggle.')}</span></li>
			<li><span>{@html t('Tap <b>Edit</b> or <b>+</b> in the top corner, then choose <b>Add Widget</b>.')}</span></li>
			<li><span>{@html t('Search for <b>MoodTracker</b> and add the medium widget.')}</span></li>
		</ol>
	{/if}
</Sheet>

<style>
	.card { padding: 4px 16px; }
	.card button { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 52px; padding: 0; border: 0; background: none; color: inherit; font-size: 0.97rem; text-align: start; }
	label { display: flex; justify-content: space-between; align-items: center; min-height: 48px; }
	.note { margin: 0 0 16px; color: var(--muted); font-size: 0.81rem; }
	span { color: var(--muted); }
	ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; counter-reset: step; }
	li { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: 0.94rem; counter-increment: step; }
	li::before { content: counter(step); display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--soft); color: var(--soft-text); font-size: 0.875rem; font-weight: 650; }
	li span { color: var(--text); }
	li :global(b) { font-weight: 650; }
</style>
