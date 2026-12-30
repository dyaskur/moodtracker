<script lang="ts">
	import { newId } from './db.ts';
	import Glyph from './Glyph.svelte';
	import { HomeWidget } from './home-widget.ts';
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

<section class="card">
	<label>Wear OS <input type="checkbox" role="switch" checked={!!settings.wearChannel} onchange={(e) => { settings.wearChannel = e.currentTarget.checked ? newId() : ""; }} /></label>
	<p class="note">{t("Share daily goals and check-ins with paired watches. The Home Screen widget setting controls mood visibility. Open and unlock this app to import changes. Turning this off discards pending watch changes.")}</p>
</section>

<Sheet bind:open title={t('Home Screen widget')}>
	<p>{t('Check in from your Home Screen by tapping a bean.')}</p>
	<label>{t("Show today's mood")} <input type="checkbox" role="switch" checked={showsMood(settings)} onchange={(e) => { settings.widgetMood = e.currentTarget.checked; }} /></label>
	<p class="note">{t(showsMood(settings) ? 'Anyone who sees your Home Screen can see it, even with a PIN lock.' : 'The widget only says that you logged today.')}</p>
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
	label { display: flex; justify-content: space-between; align-items: center; min-height: 48px; }
	.note { margin: 0 0 16px; color: var(--muted); font-size: 0.81rem; }
	span { color: var(--muted); }
</style>
