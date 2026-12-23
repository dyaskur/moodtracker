<script lang="ts">
	import Glyph from '#lib/Glyph.svelte';
	import { install, iPhone } from '#lib/install.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
</script>

<!-- The texts with <b> are our own, so {@html} is safe. -->
<Sheet bind:open={install.explaining} title={t('Install the app')}>
	{#if iPhone}
		<ol>
			{#if entries.size}<li><span><a href="/backup" onclick={() => (install.explaining = false)}>{t('Make a backup')}</a> {t('and save it to Files.')}</span></li>{/if}
			<li><span>{@html t("Tap <b>Share</b>. If you don't see it, tap <b>•••</b> first.")}</span><Glyph name="share" size={26} /></li>
			<li><span>{@html t('Choose <b>Add to Home Screen</b>.')}</span><Glyph name="add" size={26} /></li>
			{#if entries.size}<li><span>{@html t('Open the new app and tap <b>Restore a backup</b>.')}</span></li>{/if}
		</ol>
		<p class="hint">{t(entries.size ? 'The app on your Home Screen starts empty, so the backup brings your days along. This browser can delete what you log here after a week without a visit.' : 'The app on your Home Screen starts empty. This browser can delete what you log here after a week without a visit.')}</p>
	{:else}
		<ol>
			<li><span>{t("Open your browser's menu.")}</span><Glyph name="more" size={26} /></li>
			<li><span>{@html t('Choose <b>Install</b> or <b>Add to Home screen</b>.')}</span><Glyph name="add" size={26} /></li>
		</ol>
		<p class="hint">{@html t('On a computer, Chrome and Edge can do this. In Safari on a Mac, choose <b>File</b>, then <b>Add to Dock</b>.')}</p>
	{/if}
</Sheet>

<style>
	ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; counter-reset: step; }
	li { display: flex; align-items: center; gap: 12px; min-height: 52px; font-size: 0.97rem; counter-increment: step; }
	li::before { content: counter(step); display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--soft); color: var(--soft-text); font-size: 0.875rem; font-weight: 650; }
	li :global(svg) { margin-left: auto; color: var(--accent-text); }
	li :global(b), .hint :global(b) { font-weight: 650; }
	a { color: var(--accent-text); font-weight: 650; }
	.hint { margin: 12px 0 0; text-align: start; text-wrap: wrap; }
</style>
