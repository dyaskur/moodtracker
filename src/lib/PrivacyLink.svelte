<script lang="ts">
	import { native } from './cloud-api.ts';
	import { settings } from './settings.svelte.ts';
	import { t } from './text.ts';
</script>

<!-- A plain page outside the app, so stores and people without an account can read it. The phone app opens it in the browser. -->
<a href="{native ? 'https://moodtracker.gj.lc' : ''}/privacy{settings.language === 'id' ? '#id' : ''}" target="_blank" rel="external noreferrer">{t('Privacy policy')}</a>

<style>
	a { color: var(--accent-text); }
</style>
