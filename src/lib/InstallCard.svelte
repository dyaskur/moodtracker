<script lang="ts">
	import Glyph from '#lib/Glyph.svelte';
	import { install, iPhone } from '#lib/install.svelte.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { entries } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
</script>

{#if install.possible && !settings.installDismissed}
	<section class="card">
		<button class="ask" onclick={() => install.ask()}>
			<img src="/app-icons/icon.svg" alt="" />
			<span><b>{t(iPhone ? 'Add it to your Home Screen' : 'Install the app')}</b>{t(iPhone ? (entries.size ? 'A backup file brings your days along.' : 'Best done before your first day.') : 'It opens like any other app, also offline.')}</span>
		</button>
		<button class="close" aria-label={t("Don't show this again")} onclick={() => (settings.installDismissed = true)}><Glyph name="close" /></button>
	</section>
{/if}

<style>
	section { display: flex; align-items: center; padding: 0; }
	button { padding: 0; border: 0; background: none; }
	.ask { flex: 1; display: flex; align-items: center; gap: 12px; min-width: 0; padding: 10px 0 10px 14px; text-align: start; }
	img { width: 36px; }
	span { color: var(--muted); font-size: 0.78rem; }
	b { display: block; color: var(--text); font-size: 0.906rem; font-weight: 600; }
	.close { display: grid; flex: none; place-items: center; width: 44px; height: 44px; color: var(--muted); }
</style>
