<script lang="ts">
	import { settings } from '#lib/settings.svelte.ts';
	import { LANGUAGES, t, type Language } from '#lib/text.ts';
	/** Every language under its own name, so it can be found from any other. */
	const list = Object.entries(LANGUAGES) as [Language, { name: string }][];
</script>

<div class="segments" role="radiogroup" aria-label={t('Language')}>
	{#each list as [language, { name }] (language)}
		<label lang={language}><input class="visually-hidden" type="radio" name="language" bind:group={settings.language} value={language} /><b>{name}</b></label>
	{/each}
</div>

<style>
	.segments { margin: 4px 0; }
	b { padding: 0 11px; }
</style>
