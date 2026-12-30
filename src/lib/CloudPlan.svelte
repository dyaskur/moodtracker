<script lang="ts">
	import { Capacitor } from '@capacitor/core';
	import { buy, findOffer, hasPlay, manageSubscription, restorePurchases, type Offer, type Product } from './play-store.ts';
	import { checkSession, sync, synchronize } from './sync.ts';
	import { mismatched } from './sync-db.ts';
	import { locale, number, t, type Text } from './text.ts';

	const billing = $derived(sync.session!.billing!);
	const full = $derived(billing.limit ? Math.min(100, Math.round((billing.used / billing.limit) * 100)) : 0);
	const size = (bytes: number) => (bytes >= 1e9 ? `${number(bytes / 1e9, bytes % 1e9 ? 1 : 0)} GB` : `${number(Math.ceil(bytes / 1e6))} MB`);
	const PRODUCTS: { id: Product; name: Text; about: Text }[] = [
		{ id: 'cloud_lifetime', name: 'Lifetime', about: 'Pay once. 500 MB for photos.' },
		{ id: 'cloud_premium', name: 'Premium', about: '5 GB for photos. Renews every year until you cancel in Google Play.' }
	];
	// A plan for an account that this journal can't sync with would be money for nothing. CloudSync tells why.
	const mismatch = $derived(!!sync.account && mismatched(sync.account, sync.session!));
	const choices = $derived(PRODUCTS.filter(({ id }) => !mismatch && (billing.plan === 'free' || (billing.plan === 'lifetime' && id === 'cloud_premium'))));
	let offers = $state<Partial<Record<Product, Offer>>>({});
	let loading = $state(hasPlay);
	let working = $state(false);
	let message = $state<Text>();

	async function prices() {
		loading = true;
		for (const { id } of PRODUCTS) offers[id] = await findOffer(id, billing.launch).catch(() => undefined);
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

	/** The purchase is safe by now, whatever happens to the connection. */
	async function activate() {
		await checkSession().catch(() => { throw new Error('purchase_unfinished'); });
		void synchronize();
	}

	const messages: Record<string, Text> = {
		changed: 'The price changed. Check it and choose again.',
		purchase_refused: 'This purchase belongs to another MoodTracker account, or it was refunded.',
		purchase_unfinished: "Your purchase couldn't be confirmed yet. Open the app again later: you won't be charged twice.",
		store_unavailable: "Google Play isn't available right now. Try again later."
	};
	async function act(action: () => Promise<'done' | 'pending' | 'none' | void>) {
		working = true;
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
		} finally { working = false; }
	}
</script>

<div class="plan">
	{#if billing.plan === 'unknown'}
		<p class="problem" role="status">{t("Your plan can't be checked with Google Play right now. Your journal stays on this device, and changes wait here.")}</p>
	{:else if billing.plan === 'free'}
		<p>{t('Cloud sync keeps your journal and photos the same on all your devices. Everything else in MoodTracker stays free.')}</p>
		{#if !hasPlay}<p>{t("This account doesn't have cloud sync yet. Your journal stays on this device.")}</p>{/if}
	{:else}
		<p><b>{t(billing.plan === 'premium' ? 'Premium' : 'Lifetime')}</b>{#if billing.expires}{' · '}{t('until {date}', { date: new Date(billing.expires * 1000).toLocaleDateString(locale(), { dateStyle: 'long' }) })}{/if}</p>
		<label>{t('{used} of {limit} used for photos', { used: size(billing.used), limit: size(billing.limit) })}<progress max="100" value={full}></progress></label>
		{#if full >= 100}<p class="problem" role="alert">{t('Your photo storage is full. New photos stay on this device.')}</p>
		{:else if full >= 80}<p class="problem" role="status">{t('Your photo storage is {n}% full.', { n: full })}</p>{/if}
		{#if full >= 80}<p class="muted">{t('Photos you remove free up space after a week.')}</p>{/if}
	{/if}
	{#if billing.held}<p class="problem" role="status">{t('Your Premium subscription is on hold or paused. Fix the payment or resume it in Google Play, and sync comes back by itself.')}</p>{/if}
	{#if hasPlay}
		{#each choices as { id, name, about } (id)}
			{#if offers[id]}
				{const offer = $derived(offers[id]!)}
				<button class="soft offer" disabled={working} onclick={() => act(() => buy(id, offer, sync.session!.id))}>
					<b>{t(name)} · {id === 'cloud_premium' ? t('{price} a year', { price: offer.price }) : offer.price}</b>
					<small>{[t(about), offer.launch && t('Launch price for the first 1,000 people.')].filter(Boolean).join(' ')}</small>
				</button>
			{/if}
		{/each}
		{#if loading && choices.length}<p class="muted" role="status">{t('Loading prices…')}</p>
		{:else if choices.length && !choices.some(({ id }) => offers[id])}<p class="problem" role="alert">{t(messages.store_unavailable)}</p>{/if}
		{#if billing.plan !== 'premium'}<button class="quiet" disabled={working || loading} onclick={() => act(() => restorePurchases(sync.session!.id))}>{t('Restore purchases')}</button>{/if}
		{#if billing.expires || billing.held || billing.plan === 'unknown'}<button class="quiet" disabled={working} onclick={() => act(manageSubscription)}>{t('Manage subscription')}</button>{/if}
	{:else if billing.plan === 'free' && Capacitor.getPlatform() === 'web'}
		<p>{t('Get it in the MoodTracker app for Android, then sign in here with the same Google account.')}</p>
	{/if}
	{#if message}<p class="problem" role="alert">{t(message)}</p>{/if}
</div>

<style>
	.plan { margin: 12px 0; }
	p { margin: 10px 0; font-size: 0.875rem; }
	label { display: grid; gap: 6px; font-size: 0.81rem; color: var(--muted); }
	progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 8px; overflow: hidden; background: var(--inset); }
	progress::-webkit-progress-bar { background: var(--inset); }
	progress::-webkit-progress-value { background: var(--accent-strong); }
	progress::-moz-progress-bar { background: var(--accent-strong); }
	.offer { display: grid; gap: 3px; width: 100%; height: auto; margin-top: 8px; padding: 12px 14px; text-align: left; border-radius: 14px; }
	.offer b { text-align: left; }
	.offer small { font-weight: 400; white-space: normal; }
	.muted { color: var(--muted); }
	.problem { border-left: 3px solid var(--accent-strong); padding-left: 10px; }
</style>
