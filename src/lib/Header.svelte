<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goBack } from '#lib/back.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { t } from '#lib/text.ts';
	let { children, back = false, left, right }: { children: Snippet; back?: boolean; left?: Snippet; right?: Snippet } = $props();
</script>

<header>
	<span>{#if back}<button aria-label={t('Back')} onclick={goBack}><Glyph name="left" size={26} /></button>{:else if left}{@render left()}{:else}<a href="/support" aria-label={t('Calm & support')}>♡</a>{/if}</span>
	<h1>{@render children()}</h1>
	<span class="right">{@render right?.()}</span>
</header>

<style>
	header { display: grid; grid-template-columns: 56px 1fr 56px; align-items: center; min-height: 52px; }
	h1 { margin: 0; font-size: min(1.06rem, 8vw); font-weight: 650; text-align: center; }
	h1 :global(svg) { color: var(--muted); }
	.right { justify-self: end; }
	button { display: grid; place-items: center start; width: 44px; height: 44px; padding: 0; border: 0; background: none; }
	a { display: grid; place-items: center start; width: 44px; height: 44px; color: var(--accent-text); font-size: 1.6rem; text-decoration: none; }
</style>
