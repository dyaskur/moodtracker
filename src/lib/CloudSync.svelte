<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import BusyButton from './BusyButton.svelte';
	import DeleteAccount from './DeleteAccount.svelte';
	import PrivacyLink from './PrivacyLink.svelte';
	import CloudPlan from './CloudPlan.svelte';
	import Glyph from './Glyph.svelte';
	import GoogleButton from './GoogleButton.svelte';
	import Sheet from './Sheet.svelte';
	import Spinner from './Spinner.svelte';
	import { checkSession, combineAll, connectCloud, disconnectCloud, previewConnect, resolveCloud, sync, synchronize, undoConnect } from './sync.ts';
	import { combinable } from './merge.ts';
	import type { Entry } from './db.ts';
	import Photo from './Photo.svelte';
	import { MAX_PHOTOS } from './photos.ts';
	import Versions from './Versions.svelte';
	import { titleOf } from './versions.ts';
	import { dayCount, mediumDate, toKey } from './dates.ts';
	import { settings } from './settings.svelte.ts';
	import { store } from './store.svelte.ts';
	import { locale, t } from './text.ts';
	import { mismatched, UNDO_DAYS, undoable, undoEnds, type Data, type Pending } from './sync-db.ts';
	let confirming = $state(false);
	let confirmedAccount = $state<{ id: string; email: string }>();
	let doing = $state(''); // which button was tapped, so that only that one turns
	let checking = $state(true);
	let error = $state('');
	let deleted = $state(false);
	let undoing = $state(false);
	let undone = $state(false);
	let askingUpgrade = $state(false);
	let prompted = $state(false);
	const busy = $derived(!!doing || sync.busy);
	const codeOf = (e: unknown) => (e instanceof Error ? e.message : 'connection_failed');
	async function act(what: string, action: () => Promise<unknown>) {
		doing = what;
		error = '';
		try { await action(); } catch (e) { error = codeOf(e); }
		finally { doing = ''; }
	}
	onMount(() => { void checkSession().catch((e) => { if (!busy) error = codeOf(e); }).finally(() => (checking = false)); });
	const mismatch = $derived(!!sync.account && !!sync.session && mismatched(sync.account, sync.session));
	const problem = $derived(mismatch ? 'account_mismatch' : error || sync.error);
	const look = $derived(sync.busy ? 'busy' : problem || sync.conflicts.length || sync.rejected.length ? 'alert' : !sync.account ? 'cloud' : !sync.account.enabled ? 'pause' : sync.pending || !sync.account.synced ? 'sync' : 'tick');
	const synced = $derived.by(() => {
		if (!sync.account?.synced) return '';
		const time = new Date(sync.account.synced);
		return time.toLocaleString(locale(), { ...(toKey(time) !== store.today && { dateStyle: 'medium' }), timeStyle: 'short' });
	});
	$effect(() => {
		if (page.url.searchParams.get('sync') !== 'connected') { prompted = false; return; }
		if (!prompted && sync.session?.billing?.plan === 'free' && !mismatch) {
			prompted = true;
			askingUpgrade = true;
		}
	});
	$effect(() => {
		if (askingUpgrade && sync.session?.billing?.plan !== 'free') askingUpgrade = false;
	});
	function skipUpgrade() {
		askingUpgrade = false;
		if (!settings.welcomed) void goto('/welcome?offline=1', { replace: true });
		else if (page.url.searchParams.has('sync')) void goto('/settings', { replace: true });
	}
	const message = (code: string) => t(code === 'account_mismatch'
		? 'This journal belongs to another account. Sign in with that account to continue, or move the journal to this one.'
		: code === 'account_replaced' ? 'Your earlier account was deleted. Connect this journal again to sync it with your new one.'
		: code === 'account_changed' ? 'The signed-in account changed. Close this sheet and confirm the account again.'
		: code === 'conflict_changed' ? 'These versions changed in another window. Review them again before choosing.'
		: code === 'undo_gone' ? 'The journal from before is no longer kept.'
		: code === 'login_required' ? 'Sign in again to continue syncing. Your local journal is safe.'
		: code === 'payment_required' ? 'This account no longer has cloud sync. Your journal stays on this device, and changes wait here.'
		: code === 'reload_required' ? 'Changes were saved. Reload the app to show them.'
		: 'Sync could not finish. You can keep logging offline and try again later.');
	let moving = $state<{ accountId: string; email: string }>(); // the account that the person agrees to leave
	type Counts = Awaited<ReturnType<typeof previewConnect>>;
	let counts = $state<Counts | 'loading' | 'failed'>();
	/** Shows what will be combined, before the person agrees. Not when this account only continues. */
	async function openConnect({ id, email }: { id: string; email: string }) {
		confirmedAccount = { id, email };
		moving = sync.account && mismatched(sync.account, { id, email }) ? { accountId: sync.account.accountId, email: sync.account.email } : undefined;
		error = '';
		counts = undefined;
		confirming = true;
		if (sync.account?.accountId === id) return;
		counts = 'loading';
		const found = await previewConnect(id).catch(() => 'failed' as const);
		if (confirmedAccount?.id === id) counts = found;
	}
	const connect = () => act('connect', async () => {
		undone = false;
		await connectCloud(confirmedAccount!.id, moving?.accountId, () => { settings.welcomed = true; confirming = false; });
	});
	let choosing = $state(false);
	let choice = $state<{ item: Pending; photos: string[]; kept: string[] }>();
	function choosePhotos(item: Pending, mine: Data) {
		const photos = [...new Set([mine, item.conflict!.data].flatMap((day) => (day as Entry).photos))];
		choice = { item, photos, kept: [] };
		error = '';
		choosing = true;
	}
	const togglePhoto = (id: string) => { const { kept } = choice!; choice!.kept = kept.includes(id) ? kept.filter((other) => other !== id) : [...kept, id]; };
</script>

{#snippet who(email: string)}<i class="face" aria-hidden="true">{email[0]?.toUpperCase()}</i>{/snippet}
{#snippet warn(text: string)}<p class="problem" role="alert"><Glyph name="alert" size={18} /><span>{text}</span></p>{/snippet}

<section class="card cloud" aria-labelledby="cloud-title">
	<header>
		<div class="sign">{#if look === 'busy'}<Spinner size={26} />{:else}<Glyph name={look} size={26} />{/if}</div>
		<div>
			<div class="name"><h2 id="cloud-title">{t('Cloud sync')}</h2>{#if !sync.account}<span class="badge">{t('Optional')}</span>{/if}</div>
			{#if sync.account}
				<p class="state" role="status">{sync.busy ? t('Syncing…') : look === 'alert' ? t('Needs your attention') : !sync.account.enabled ? t('Sync paused') : sync.pending ? t('{count} changes waiting', { count: sync.pending }) : sync.account.synced ? t('Up to date') : t('Ready to sync')}</p>
				{#if sync.busy}<p>{sync.progress ? t('{done} of {total} changes sent', { ...sync.progress }) : t('Getting changes from your account…')}{#if sync.progress && sync.progress.total > 20}<br />{t('You can keep using the app.')}{/if}</p>
				{:else if synced}<p>{t('Last synced')}: {synced}</p>{/if}
			{:else}<p>{t('Keep this journal on your devices. Logging always works offline.')}</p>{/if}
		</div>
		{#if sync.busy}
			<div class="bar" role="progressbar" aria-label={t('Syncing…')} aria-valuemin="0" aria-valuemax={sync.progress?.total} aria-valuenow={sync.progress?.done}>
				<i class={{ going: !sync.progress }} style:scale={sync.progress ? `${sync.progress.done / sync.progress.total} 1` : undefined}></i>
			</div>
		{/if}
	</header>

	{#if deleted && !sync.session}<p role="status">{t('Your account was deleted.')}</p>{/if}
	{#if undone && !sync.account}<p role="status">{t('This device is back as it was before you connected it.')}</p>{/if}
	{#if problem}{@render warn(message(problem))}{/if}
	{#if page.url.searchParams.get('sync') === 'login_failed'}{@render warn(t('Google sign-in was cancelled or could not finish. Try again.'))}{/if}
	{#each sync.rejected as item (item.key)}
		{@render warn(`${titleOf(item.kind, item.id, item.data)}: ${t(item.rejected === 'too_large' ? 'This record is too large to sync. It is safe on this device. Shorten it or delete it to retry; other records can still sync.'
			: item.rejected === 'storage_full' ? 'Your photo storage is full. This day stays on this device and syncs when there is room.' : 'This record is not supported by cloud sync. It is safe on this device. Edit or remove it to retry; other records can still sync.')}`)}
	{/each}

	{#if sync.conflicts.length}
		<div class="conflicts">
			<h3>{t('Choose which version to keep')}</h3>
			<p>{t('Both versions are kept until you choose.')}</p>
			<p class="muted">{t('Combining keeps the notes, photos and icons of both. Where a day has room for only one value, such as the mood, the last change counts. Settings and goals come from the cloud.')}</p>
			{#if sync.conflicts.length > 1}
				<BusyButton look="primary" busy={doing === 'combine'} disabled={busy} onclick={() => act('combine', combineAll)}>{t('Combine all')}</BusyButton>
			{/if}
			{#each sync.conflicts as item (item.key)}
				{const mine = $derived('next' in item ? item.next! : item.data)}
				{const joins = $derived(combinable(item.kind, mine, item.conflict!.data))}
				{const both = $derived(item.kind === 'entries' && mine && item.conflict!.data)}
				<article>
					<h4>{titleOf(item.kind, item.id, mine, item.conflict!.data)}</h4>
					<Versions {item} {mine} />
					{#if both && !joins}<p class="muted">{t('Together these have more than {n} photos, the most for one day. Choose which ones to keep to combine them.', { n: MAX_PHOTOS })}</p>{/if}
					{#if joins}<BusyButton look="soft" busy={doing === `both ${item.key}`} disabled={busy} onclick={() => act(`both ${item.key}`, () => resolveCloud(item, 'both'))}>{t('Combine both')}</BusyButton>
					{:else if both}<BusyButton look="soft" disabled={busy} onclick={() => choosePhotos(item, mine)}>{t('Combine and choose photos')}</BusyButton>{/if}
					<div class="pair">
						<BusyButton look="quiet" busy={doing === `mine ${item.key}`} disabled={busy} onclick={() => act(`mine ${item.key}`, () => resolveCloud(item, 'mine'))}>{t('Keep this device')}</BusyButton>
						<BusyButton look="quiet" busy={doing === `cloud ${item.key}`} disabled={busy} onclick={() => act(`cloud ${item.key}`, () => resolveCloud(item, 'cloud'))}>{t('Keep cloud version')}</BusyButton>
					</div>
				</article>
			{/each}
		</div>
	{/if}

	{#if sync.account || sync.session}
		{const email = $derived((sync.account ?? sync.session)!.email)}
		<div class="who">
			{@render who(email)}
			<div>
				<p class="account">{email}</p>
				{#if sync.session?.billing?.plan === 'lifetime'}<p class="plan"><Glyph name="tick" size={14} />{t('Premium Lifetime')}</p>{/if}
			</div>
		</div>
	{/if}
	{#if sync.session?.billing && !askingUpgrade}<CloudPlan />{/if}

	{#if !sync.session}
		{#if checking && sync.account?.enabled}<BusyButton look="soft" busy onclick={() => {}}>{t('Checking your account…')}</BusyButton>
		{:else}<GoogleButton look="soft" />{/if}
	{:else if sync.session.billing?.plan === 'free'}<!-- the plan is above -->
		{#if !settings.welcomed}<button class="quiet" disabled={busy} onclick={skipUpgrade}>{t('Skip for now, use offline only (no cloud sync)')}</button>{/if}
	{:else if !sync.account?.enabled || sync.session.id !== sync.account.accountId}
		<BusyButton look="primary" disabled={busy} onclick={() => openConnect(sync.session!)}>{t(sync.account && mismatched(sync.account, sync.session) ? 'Move to this account' : 'Connect this journal')}</BusyButton>
	{:else}
		<BusyButton look="soft" busy={sync.busy} disabled={busy} onclick={() => act('sync', synchronize)}>{t(sync.busy ? 'Syncing…' : 'Sync now')}</BusyButton>
	{/if}

	{#if sync.account?.joined && undoable(sync.account) && (!sync.busy || sync.account.foreign)}<!-- a first sync can still find that there is nothing to undo -->
		<div class="undo">
			<p>{t('Connected on {date}. Until {end} you can put this device back as it was before.', { date: mediumDate(toKey(new Date(sync.account.joined))), end: mediumDate(toKey(new Date(undoEnds(sync.account.joined)))) })}</p>
			<button class={['text', { off: busy }]} disabled={busy} onclick={() => { error = ''; undoing = true; }}>{t('Undo connecting')}</button>
		</div>
	{/if}
	{#if sync.session || sync.account?.enabled}
		<footer>
			<BusyButton look="quiet" busy={doing === 'disconnect'} disabled={busy || checking} onclick={() => act('disconnect', disconnectCloud)}>{t(doing === 'disconnect' ? 'Disconnecting…' : 'Disconnect')}</BusyButton>
			{#if sync.session}<DeleteAccount disabled={!!doing} ondeleted={() => { deleted = true; error = ''; }} onsignedout={() => (error = 'login_required')} />{/if}
		</footer>
	{/if}
</section>

<Sheet bind:open={askingUpgrade} title={t('Upgrade to Premium Lifetime')}>
	{#if sync.session?.billing}
		<p><b>{sync.session.email}</b></p>
		<CloudPlan primary onactivated={() => (askingUpgrade = false)} />
	{/if}
	<button class="quiet" onclick={skipUpgrade}>{t('Skip for now, use offline only (no cloud sync)')}</button>
</Sheet>

<Sheet bind:open={confirming} title={t(moving ? 'Move this journal to another account?' : 'Connect this journal')}>
	{#if moving}
		<p>{t('From {old} to {new}', { old: moving.email, new: confirmedAccount!.email })}</p>
		<p>{t('This device stops syncing with the old account and combines its journal with the one in the new account. Only do this if both accounts are yours.')}</p>
		<p>{t('The old account and your other devices keep their copy. To delete that copy, sign in with the old account and choose "Delete account".')}</p>
		{#if sync.pending}<p role="alert">{t('Some changes have not reached the old account yet. They only go to the new one.')}</p>{/if}
	{:else}
		<div class="who chip">{@render who(confirmedAccount!.email)}<p>{confirmedAccount!.email}</p></div>
	{/if}
	{#if counts === 'loading'}<p class="comparing" role="status"><Spinner /> {t('Comparing with your account…')}</p>
	{:else if counts === 'failed'}<p role="status">{t("The account can't be compared right now. You can still continue.")}</p>
	{:else if counts}
		{#if counts.cloud + counts.both}
			<dl>
				<div><dt>{t('Only on this device')}</dt><dd>{dayCount(counts.here)}</dd></div>
				<div><dt>{t('Only in your account')}</dt><dd>{dayCount(counts.cloud)}</dd></div>
				<div><dt>{t('In both, will be combined')}</dt><dd>{dayCount(counts.both)}</dd></div>
			</dl>
		{:else}<p>{t('This account has no days yet. {days} from this device will be uploaded.', { days: dayCount(counts.here) })}</p>{/if}
	{/if}
	<ul>
		<li>{t('Existing days, photos, custom blocks, medications, goals, safety plan and preferences will sync with this account. Your PIN stays on this device.')}</li>
		<li>{t('If this account already has a journal, the two are combined. A day that is in both keeps the notes, photos and icons of both; for a single value, such as the mood, the last change counts. Settings and goals come from the account.')}</li>
		<li>{t('Use this same account on your other devices.')}</li>
		<li>{t('If this device and the account both have a journal already, you can undo this here for {days} days.', { days: UNDO_DAYS })}</li>
	</ul>
	<p><PrivacyLink /></p>
	<BusyButton look="primary" busy={doing === 'connect'} disabled={busy} onclick={connect}>{t(doing === 'connect' ? 'Connecting…' : 'Confirm and sync')}</BusyButton>
	<button class="quiet" disabled={!!doing} onclick={() => (confirming = false)}>{t('Cancel')}</button>
	{#if error}<p role="alert">{message(error)}</p>{/if}
</Sheet>

<Sheet bind:open={choosing} title={t('Choose up to {n} photos', { n: MAX_PHOTOS })}>
	{#if choice}
		<p>{t('The notes, icons and everything else are combined. Photos you leave out are removed from this day.')}</p>
		<div class="photos">
			{#each choice.photos as id, i (id)}
				{const on = $derived(choice.kept.includes(id))}
				<button aria-label={t('Keep photo {n}', { n: i + 1 })} aria-pressed={on} disabled={!on && choice.kept.length >= MAX_PHOTOS} onclick={() => togglePhoto(id)}><Photo {id} alt="" />{#if on}<i><Glyph name="tick" size={18} /></i>{/if}</button>
			{/each}
		</div>
		<BusyButton look="primary" busy={doing === 'photos'} disabled={busy || !choice.kept.length} onclick={() => act('photos', async () => { await resolveCloud(choice!.item, 'both', $state.snapshot(choice!.kept)); choosing = false; })}>{t('Combine both')}</BusyButton>
		<button class="quiet" disabled={!!doing} onclick={() => (choosing = false)}>{t('Cancel')}</button>
		{#if error}<p role="alert">{message(error)}</p>{/if}
	{/if}
</Sheet>

<Sheet bind:open={undoing} title={t('Undo connecting?')}>
	<p>{t('This device goes back to the journal it had before you connected it, and sync stops here.')}</p>
	<p>{t('Whatever you changed here since then leaves this device. Changes that synced stay in your account.')}</p>
	{#if sync.pending}<p role="alert">{t('Some changes have not synced yet, and they would be lost.')}</p>{/if}
	<p>{t('Your account and your other devices keep the combined journal. Connecting again combines them again.')}</p>
	<BusyButton look="primary" danger busy={doing === 'undo'} disabled={busy} onclick={() => act('undo', async () => { await undoConnect(); undone = true; undoing = false; })}>{t(doing === 'undo' ? 'One moment…' : 'Put it back')}</BusyButton>
	<button class="quiet" disabled={!!doing} onclick={() => (undoing = false)}>{t('Cancel')}</button>
	{#if error}<p role="alert">{message(error)}</p>{/if}
</Sheet>

<style>
	.cloud { padding: 0 16px 16px; overflow: hidden; }
	p { margin: 12px 0 0; font-size: 0.875rem; }
	h3 { margin: 16px 0 0; font-size: 0.97rem; }
	h4 { margin: 0 0 10px; overflow-wrap: anywhere; }
	.muted { color: var(--muted); font-size: 0.81rem; }

	/* How sync is doing, before anything else. Only --soft-text can be read on --soft. */
	header { position: relative; display: flex; align-items: center; gap: 14px; margin: 0 -16px; padding: 18px 16px; background: var(--soft); color: var(--soft-text); }
	header > div:nth-child(2) { flex: 1; min-width: 0; }
	.sign { flex: none; display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: var(--card); color: var(--accent-text); }
	h2 { margin: 0; font-size: 0.875rem; font-weight: 600; }
	header p { margin: 1px 0 0; font-size: 0.81rem; }
	header .state { font-size: 1.125rem; font-weight: 700; line-height: 1.3; }
	.name { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
	.badge { border-radius: 20px; padding: 3px 9px; background: var(--card); font-size: 0.75rem; }
	.bar { position: absolute; inset: auto 0 0; height: 4px; overflow: hidden; background: color-mix(in srgb, var(--accent-strong) 18%, transparent); }
	.bar i { display: block; height: 100%; background: var(--accent-strong); transform-origin: left; transition: scale 0.3s; }
	.bar .going { width: 35%; animation: go 1.3s ease-in-out infinite; }
	@keyframes go { from { transform: translateX(-100%); } to { transform: translateX(290%); } }
	@media (prefers-reduced-motion: reduce) { .bar .going { width: 100%; opacity: 0.5; animation: none !important; } }

	.problem { display: flex; gap: 10px; padding: 11px 12px; border-radius: 12px; background: var(--gold-soft); color: var(--text); }
	.problem :global(svg) { margin-top: 1px; color: var(--gold-text); }
	.problem span { min-width: 0; overflow-wrap: anywhere; }

	.who { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
	.who div { min-width: 0; }
	.who p { margin: 0; }
	.face { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--soft); color: var(--soft-text); font-style: normal; font-weight: 700; }
	.account { font-weight: 600; overflow-wrap: anywhere; }
	.who .plan { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; padding: 2px 9px 2px 7px; border-radius: 20px; background: var(--gold-soft); color: var(--gold-text); font-size: 0.75rem; font-weight: 600; }
	.cloud > :global(.primary), .cloud > :global(.soft) { margin-top: 16px; }

	.undo { margin-top: 16px; padding: 12px 14px 2px; border-radius: 12px; background: var(--inset); }
	.undo p { margin: 0; color: var(--muted); font-size: 0.81rem; }
	.undo .text { transition: opacity 0.2s; }
	.undo .off { opacity: 0.5; }
	footer { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); margin: 16px -16px -16px; border-top: 1px solid var(--line); }
	footer :global(> button) { min-height: 50px; margin: 0; }
	footer :global(> button + button) { border-left: 1px solid var(--line); }

	.conflicts { padding-bottom: 16px; border-bottom: 1px solid var(--line); }
	.conflicts > p { margin-top: 6px; }
	.conflicts > :global(.primary) { margin-top: 14px; }
	article { margin-top: 14px; padding: 14px; border: 1px solid var(--faint); border-radius: 14px; }
	.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
	.pair :global(button) { margin: 0; padding: 6px; border: 1px solid var(--faint); border-radius: 12px; color: var(--text); }

	/* In the sheets */
	.chip { justify-content: center; margin: 0 0 16px; }
	.chip .face { width: 30px; height: 30px; font-size: 0.81rem; }
	.chip p { font-weight: 600; overflow-wrap: anywhere; }
	.comparing { display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--muted); }
	dl { margin: 0 0 16px; padding: 4px 14px; border-radius: 12px; background: var(--inset); font-size: 0.875rem; }
	dl div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; }
	dl div + div { border-top: 1px solid var(--line); }
	dd { margin: 0; font-weight: 600; white-space: nowrap; }
	ul { display: grid; gap: 8px; margin: 0 0 16px; padding-left: 20px; font-size: 0.84rem; }
	li::marker { color: var(--accent); }
	.photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px; }
	.photos button { position: relative; aspect-ratio: 1; padding: 0; border: 0; border-radius: 12px; background: var(--tile); }
	.photos button:disabled { opacity: 0.45; }
	.photos [aria-pressed='true'] { outline: 3px solid var(--accent-strong); outline-offset: 1px; }
	.photos i { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--accent-strong); color: var(--on-accent); }
</style>
