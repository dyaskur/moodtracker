<script lang="ts">
	import Cookie from '#lib/Cookie.svelte';
	import { fromKey } from '#lib/dates.ts';
	import { fortuneOf } from '#lib/fortunes.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { store } from '#lib/store.svelte.ts';
	/** The cookie at the top of the calendar, with a dot until it is opened that day. */
	const opened = $derived(settings.fortune === store.today);
	const day = $derived(fromKey(store.today).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }));
	let open = $state(false);
</script>

<button class="cookie" aria-label={opened ? "Today's fortune" : "Open today's fortune cookie"} onclick={() => (open = true)}>
	<span class={{ fresh: !opened }}><Cookie /></span>
</button>

<Sheet bind:open title="Fortune cookie">
	<div class={['stage', { opened }]}>
		<!-- It is here before the tap, so that a screen reader says the line when it comes. -->
		<div role="status">{#if opened}<p class="paper"><small>{day}</small>{fortuneOf(store.today)}</p>{/if}</div>
		<button class="big" aria-label="Break the cookie" aria-disabled={opened} onclick={() => (settings.fortune = store.today)}><Cookie open={opened} /></button>
	</div>
	<p class="after">{opened ? 'There is a new one tomorrow.' : 'Tap it to break it open.'}</p>
</Sheet>

<style>
	button { padding: 0; border: 0; background: none; }
	.cookie { display: grid; place-items: center end; width: 44px; height: 44px; }
	.cookie span { position: relative; width: 32px; }
	.fresh::after { content: ''; position: absolute; top: -3px; right: -4px; width: 9px; height: 9px; border: 2px solid var(--bg); border-radius: 50%; background: var(--irritable-3); box-sizing: content-box; }

	.stage { display: grid; justify-items: center; align-content: end; min-height: 250px; }
	.big { width: 150px; margin-top: 18px; }
	.opened .big { cursor: default; }
	.stage:not(.opened) .big { animation: wiggle 1.8s ease-in-out infinite; }
	@keyframes wiggle { 0%, 70%, 100% { transform: none; } 78% { transform: rotate(-5deg); } 88% { transform: rotate(5deg); } }
	.paper { position: relative; display: grid; gap: 6px; width: min(280px, 78vw); margin: 0; padding: 22px 22px 26px; border-radius: 4px 4px 22px 4px; background: light-dark(#dff0c4, #3d5640); font-size: 1.06rem; font-weight: 600; line-height: 1.35; text-wrap: balance; animation: rise 0.45s ease-out; }
	.paper small { color: light-dark(#356b42, #a9d8b2); font-size: 0.81rem; }
	@keyframes rise { from { opacity: 0; transform: translateY(90px) scale(0.5); } }
	.after { margin: 18px 0 0 !important; color: var(--muted); font-size: 0.875rem; }
	@media (prefers-reduced-motion: reduce) { .stage:not(.opened) .big { animation: none; } }
</style>
