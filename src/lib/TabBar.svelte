<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Bean from '#lib/Bean.svelte';
	import { MOODS, type Mood } from '#lib/db.ts';
	import { entries, saveEntry, store } from '#lib/store.svelte.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { themeOf } from '#lib/themes.ts';
	import { t } from '#lib/text.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();
	let log: HTMLButtonElement;
	function close() {
		open = false;
		log.focus();
	}
	const today = $derived(`/entry?date=${store.today}`);

	const pick = async (mood: Mood) => {
		if (await saveEntry(store.today, (e) => { e.mood = mood; })) goto(today);
	};
</script>

{#snippet tab(href: string, label: string, icon: string)}
	<a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			{#if icon === 'calendar'}<path class="out" d="M7 2v3M17 2v3" /><rect x="3" y="4" width="18" height="17" rx="4" /><path class="cut" d="M7.5 11h.01M12 11h.01M16.5 11h.01M7.5 15.5h.01M12 15.5h.01" />
			{:else if icon === 'report'}<rect x="3" y="12" width="4.6" height="9" rx="1.6" /><rect x="9.7" y="4" width="4.6" height="17" rx="1.6" /><rect x="16.4" y="9" width="4.6" height="12" rx="1.6" />
			{:else if icon === 'journal'}<path d="M5 5a3 3 0 0 1 3-3h11v20H8a3 3 0 0 1-3-3z" /><path class="cut" d="M9 8h6M9 12h6" />
			{:else}<circle cx="12" cy="7.5" r="4.5" /><path d="M3 21a9 7.5 0 0 1 18 0z" />{/if}
		</svg>
		{label}
	</a>
{/snippet}

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') close(); }} />

{#if open}
	<button class="veil" aria-label={t('Close')} onclick={close}></button>
	<div class="pop" role="dialog" aria-label={t('How was your day?')}>
		<h2 tabindex="-1" {@attach (h2) => h2.focus()}>{t('How was your day?')}</h2>
		<div class="beans">
			{#each [5, 4, 3, 2, 1] as const as mood (mood)}
				<button aria-label={t(MOODS[mood])} onclick={() => pick(mood)}><Bean {mood} />{#if !themeOf(settings.beans).faces}<small>{t(MOODS[mood])}</small>{/if}</button>
			{/each}
		</div>
	</div>
{/if}

<nav>
	<div class="bar"></div>
	{@render tab('/', t('Calendar'), 'calendar')}
	{@render tab('/report', t('Report'), 'report')}
	<button bind:this={log} class="log" aria-label={t('Log today')} aria-expanded={open} onclick={() => (entries.get(store.today)?.mood ? goto(today) : (open = !open))}><Bean mood={4} /></button>
	{@render tab('/journal', t('Journal'), 'journal')}
	{@render tab('/settings', t('Settings'), 'settings')}
</nav>

<style>
	nav, .pop { position: fixed; inset: auto 0 0; z-index: 2; margin: 0 auto; }
	nav { display: grid; grid-template-columns: repeat(5, 1fr); height: calc(78px + env(safe-area-inset-bottom)); padding: 0 max(6px, 50% - 300px); } /* the bar is as wide as the screen, its buttons stay together */
	.bar { position: absolute; inset: 0; background: radial-gradient(circle 41px at 50% 4px, var(--notch, var(--bg)) 40px, var(--card) 41px); }
	a { --tab: light-dark(#b9bdb4, #707070); position: relative; display: grid; justify-items: center; align-content: start; gap: 3px; padding-top: 10px; color: var(--muted); font-size: min(0.66rem, 4vw, 18px); font-weight: 550; text-decoration: none; }
	a svg { width: 25px; height: 25px; fill: var(--tab); }
	.out { stroke: var(--tab); stroke-width: 2.6; stroke-linecap: round; }
	.cut { fill: none; stroke: var(--card); stroke-width: 2.2; stroke-linecap: round; }
	[aria-current] { --tab: var(--accent); color: var(--accent-text); }
	button { padding: 0; border: 0; background: none; }
	.log { position: relative; justify-self: center; align-self: start; width: 64px; margin-top: -28px; filter: drop-shadow(0 3px 6px #0002); }
	.veil { position: fixed; inset: 0; z-index: 1; background: color-mix(in srgb, var(--bg) 45%, #0000); backdrop-filter: blur(7px); animation: fade 0.15s; }
	.pop { inset: auto 38px calc(126px + env(safe-area-inset-bottom)); max-width: 340px; padding: 18px 16px 20px; border-radius: 22px; background: var(--card); box-shadow: 0 10px 34px #0002; text-align: center; animation: rise 0.18s ease-out; }
	.pop::after { content: ''; position: absolute; left: 50%; bottom: -9px; width: 20px; height: 20px; border-radius: 3px; background: var(--card); transform: translateX(-50%) rotate(45deg); }
	h2 { margin: 0 0 14px; outline: none; font-size: 1rem; font-weight: 600; }
	.beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
	.beans button { display: grid; align-content: start; gap: 6px; min-width: 0; }
	small { color: var(--muted); font-size: 0.72rem; line-height: 1.15; }
	@keyframes fade { from { opacity: 0; } }
	@keyframes rise { from { opacity: 0; transform: translateY(12px) scale(0.96); } }
</style>
