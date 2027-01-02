<script lang="ts">
	import { Capacitor } from '@capacitor/core';
	import BusyButton from './BusyButton.svelte';
	import Spinner from './Spinner.svelte';
	import { buy, findOffer, hasPlay, restorePurchases, type Offer } from './play-store.ts';
	import { checkSession, sync, synchronize } from './sync.ts';
	import { mismatched } from './sync-db.ts';
	import { number, t, type Text } from './text.ts';

	let { primary = false, onactivated }: { primary?: boolean; onactivated?: () => void } = $props();

	const billing = $derived(sync.session!.billing!);
	const full = $derived(billing.limit ? Math.min(100, Math.round((billing.used / billing.limit) * 100)) : 0);
	const size = (bytes: number) => (bytes >= 1e9 ? `${number(bytes / 1e9, bytes % 1e9 ? 1 : 0)} GB` : `${number(Math.ceil(bytes / 1e6))} MB`);
	// A plan for an account that this journal can't sync with would be money for nothing. CloudSync tells why.
	const mismatch = $derived(!!sync.account && mismatched(sync.account, sync.session!));
	const canBuy = $derived(!mismatch && billing.plan === 'free');
	let offer = $state<Offer>();
	let loading = $state(hasPlay);
	let doing = $state<'' | 'buy' | 'restore'>('');
	let message = $state<Text>();
	let fetched = false;

	async function prices() {
		if (!canBuy) { loading = false; return; }
		fetched = true;
		loading = true;
		offer = await findOffer(billing.launch).catch(() => undefined);
		loading = false;
	}
	async function open() {
		// Also finds a purchase from another phone, or one that Google Play confirmed since.
		if (billing.plan === 'free') try {
			if (await restorePurchases(sync.session!.id) === 'done') await activate();
		} catch { /* the button tells why */ }
		await prices();
	}
	if (hasPlay) void open();

	// Reload prices if the account becomes eligible to buy after mount (e.g. refund or outage recovery).
	$effect(() => {
		if (!canBuy) { fetched = false; offer = undefined; return; }
		if (hasPlay && !fetched && !loading) void prices();
	});

	/** The purchase is safe by now, whatever happens to the connection. */
	async function activate() {
		await checkSession().catch(() => { throw new Error('purchase_unfinished'); });
		void synchronize();
		onactivated?.();
	}

	const messages: Record<string, Text> = {
		changed: 'The price changed. Check it and choose again.',
		purchase_refused: 'This purchase belongs to another StarMood account, or it was refunded.',
		purchase_unfinished: "Your purchase couldn't be confirmed yet. Open the app again later: you won't be charged twice.",
		store_unavailable: "Google Play isn't available right now. Try again later."
	};
	async function act(what: typeof doing, action: () => Promise<'done' | 'pending' | 'none' | void>) {
		doing = what;
		message = undefined;
		try {
			const result = await action();
			if (result === 'pending') message = 'Your payment is still pending. Sync starts once Google Play confirms it.';
			if (result === 'none') message = 'No purchase was found in this Google Play account.';
			if (result === 'done') await activate();
		} catch (error) {
			const code = error instanceof Error ? error.message : '';
			if (code !== 'cancelled') message = messages[code] ?? messages.store_unavailable;
			if (code === 'changed') { await checkSession().catch(() => {}); await prices(); }
		} finally { doing = ''; }
	}
</script>

<div class="plan">
	{#if billing.plan === 'unknown'}
		<p class="problem" role="status">{t("Your plan can't be checked with Google Play right now. Your journal stays on this device, and changes wait here.")}</p>
	{:else if billing.plan === 'free'}
		<p>{t('Cloud sync keeps your journal and photos the same on all your devices. Everything else in StarMood stays free.')}</p>
		{#if !hasPlay}<p>{t("This account doesn't have cloud sync yet. Your journal stays on this device.")}</p>{/if}
	{:else}
		<label>{t('{used} of {limit} used for photos', { used: size(billing.used), limit: size(billing.limit) })}<progress max="100" value={full}></progress></label>
		{#if full >= 100}<p class="problem" role="alert">{t('Your photo storage is full. New photos stay on this device.')}</p>
		{:else if full >= 80}<p class="problem" role="status">{t('Your photo storage is {n}% full.', { n: full })}</p>{/if}
		{#if full >= 80}<p class="muted">{t('Photos you remove free up space after a week.')}</p>{/if}
	{/if}
	{#if hasPlay}
		{#if canBuy}
			{#if offer}
				<button class="{primary ? 'primary' : 'soft'} offer" aria-busy={doing === 'buy'} disabled={!!doing || loading} onclick={() => act('buy', () => buy(offer!, sync.session!.id))}>
					<b>{t('Premium Lifetime')} · {offer.price}</b>
					{#if doing === 'buy'}<Spinner />{/if}
					<small>{[t('Pay once.'), offer.launch && t('Launch price for the first 1,000 people.')].filter(Boolean).join(' ')}</small>
				</button>
			{:else if loading}<p class="muted loading" role="status"><Spinner /> {t('Loading prices…')}</p>
			{:else}<p class="problem" role="alert">{t(messages.store_unavailable)}</p>{/if}
		{/if}
		{#if billing.plan !== 'lifetime'}<BusyButton look="quiet" busy={doing === 'restore'} disabled={!!doing || loading} onclick={() => act('restore', () => restorePurchases(sync.session!.id))}>{t('Restore purchases')}</BusyButton>{/if}
	{:else if billing.plan === 'free' && Capacitor.getPlatform() === 'web'}
		<p>{t('Get it in the StarMood app for Android, then sign in here with the same Google account.')}</p>
	{/if}
	{#if message}<p class="problem" role="alert">{t(message)}</p>{/if}
</div>

<style>
	.plan { margin: 14px 0 0; }
	p { margin: 10px 0; font-size: 0.875rem; }
	label { display: grid; gap: 7px; font-size: 0.81rem; color: var(--muted); }
	.loading { display: flex; align-items: center; gap: 10px; }
	progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 8px; overflow: hidden; background: var(--faint); }
	progress::-webkit-progress-bar { background: var(--faint); }
	progress::-webkit-progress-value { border-radius: 8px; background: var(--accent-strong); }
	progress::-moz-progress-bar { border-radius: 8px; background: var(--accent-strong); }
	.offer { display: grid; grid-template-columns: 1fr auto; place-items: center start; gap: 3px 10px; width: 100%; height: auto; margin-top: 8px; padding: 12px 14px; text-align: left; border-radius: 14px; }
	.offer b { text-align: left; }
	.offer small { grid-column: 1; font-weight: 400; white-space: normal; }
	.muted { color: var(--muted); }
	.problem { padding: 11px 12px; border-radius: 12px; background: var(--gold-soft); color: var(--text); }
</style>
