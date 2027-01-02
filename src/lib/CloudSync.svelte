<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DeleteAccount from './DeleteAccount.svelte';
	import PrivacyLink from './PrivacyLink.svelte';
	import CloudPlan from './CloudPlan.svelte';
	import Glyph from './Glyph.svelte';
	import GoogleButton from './GoogleButton.svelte';
	import Sheet from './Sheet.svelte';
	import { checkSession, combineAll, connectCloud, disconnectCloud, previewConnect, resolveCloud, sync, synchronize, undoConnect } from './sync.ts';
	import { combinable } from './merge.ts';
	import type { Entry } from './db.ts';
	import Photo from './Photo.svelte';
	import { MAX_PHOTOS } from './photos.ts';
	import Versions from './Versions.svelte';
	import { titleOf } from './versions.ts';
	import { dayCount, mediumDate, toKey } from './dates.ts';
	import { settings } from './settings.svelte.ts';
	import { t } from './text.ts';
	import { mismatched, UNDO_DAYS, undoable, undoEnds, type Data, type Pending } from './sync-db.ts';
	let confirming = $state(false);
	let confirmedAccount = $state<{ id: string; email: string }>();
	let working = $state(false);
	let error = $state('');
	let deleted = $state(false);
	let undoing = $state(false);
	let undone = $state(false);
	let askingUpgrade = $state(false);
	let prompted = $state(false);
	async function act(action: () => Promise<unknown>) {
		working = true;
		error = '';
		try { await action(); } catch (e) { error = e instanceof Error ? e.message : 'connection_failed'; }
		finally { working = false; }
	}
	onMount(() => { void act(checkSession); });
	const mismatch = $derived(!!sync.account && !!sync.session && mismatched(sync.account, sync.session));
	const problem = $derived(mismatch ? 'account_mismatch' : error || sync.error);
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

<section class="card cloud" aria-labelledby="cloud-title">
	<div class="heading"><h2 id="cloud-title">{t('Cloud sync')}</h2><span class="badge">{t('Optional')}</span></div>
	<p>{t('Keep this journal on your devices. Logging always works offline.')}</p>
	{#if sync.account}
		<p class="account">{sync.account.email}</p>
		<p role="status">{sync.busy ? t('Syncing…') : !sync.account.enabled ? t('Sync paused') : sync.pending ? t('{count} changes waiting', { count: sync.pending }) : sync.account.synced ? t('Up to date') : t('Ready to sync')}</p>
		{#if sync.account.synced}<p class="muted">{t('Last synced')}: {new Date(sync.account.synced).toLocaleString(settings.language)}</p>{/if}
	{/if}
	{#if deleted && !sync.session}<p role="status">{t('Your account was deleted.')}</p>{/if}
	{#if undone && !sync.account}<p role="status">{t('This device is back as it was before you connected it.')}</p>{/if}
	{#if problem}<p class="problem" role="alert">{message(problem)}</p>{/if}
	{#if page.url.searchParams.get('sync') === 'login_failed'}<p class="problem" role="alert">{t('Google sign-in was cancelled or could not finish. Try again.')}</p>{/if}
	{#if sync.session?.billing && !askingUpgrade}<CloudPlan />{/if}
	<div class="actions">
		{#if !sync.session}
			<GoogleButton look="soft" />
		{:else if sync.session.billing?.plan === 'free'}<!-- the plan is above -->
			{#if !settings.welcomed}<button class="quiet" disabled={working} onclick={skipUpgrade}>{t('Skip for now, use offline only (no cloud sync)')}</button>{/if}
		{:else if !sync.account?.enabled || sync.session.id !== sync.account.accountId}
			<button class="soft" disabled={working || sync.busy} onclick={() => openConnect(sync.session!)}>{t(sync.account && mismatched(sync.account, sync.session) ? 'Move to this account' : 'Connect this journal')}</button>
		{:else}
			<button class="soft" disabled={working || sync.busy} onclick={() => act(synchronize)}>{t('Sync now')}</button>
		{/if}
		{#if sync.session || sync.account?.enabled}<button class="quiet" disabled={working || sync.busy} onclick={() => act(disconnectCloud)}>{t('Disconnect')}</button>{/if}
		{#if sync.session}<DeleteAccount ondeleted={() => { deleted = true; error = ''; }} onsignedout={() => (error = 'login_required')} />{/if}
	</div>
	{#if sync.account?.joined && undoable(sync.account) && !sync.busy}
		<div class="undo">
			<p class="muted">{t('Connected on {date}. Until {end} you can put this device back as it was before.', { date: mediumDate(toKey(new Date(sync.account.joined))), end: mediumDate(toKey(new Date(undoEnds(sync.account.joined)))) })}</p>
			<button class="quiet" disabled={working} onclick={() => { error = ''; undoing = true; }}>{t('Undo connecting')}</button>
		</div>
	{/if}
	{#each sync.rejected as item (item.key)}
		<p class="problem" role="alert">{titleOf(item.kind, item.id, item.data)}: {t(item.rejected === 'too_large' ? 'This record is too large to sync. It is safe on this device. Shorten it or delete it to retry; other records can still sync.'
			: item.rejected === 'storage_full' ? 'Your photo storage is full. This day stays on this device and syncs when there is room.' : 'This record is not supported by cloud sync. It is safe on this device. Edit or remove it to retry; other records can still sync.')}</p>
	{/each}
	{#if sync.conflicts.length}
		<h3>{t('Choose which version to keep')}</h3>
		<p>{t('Both versions are kept until you choose.')}</p>
		<p>{t('Combining keeps the notes, photos and icons of both. Where a day has room for only one value, such as the mood, the last change counts. Settings and goals come from the cloud.')}</p>
		{#if sync.conflicts.length > 1}
			<button class="soft" disabled={working || sync.busy} onclick={() => act(combineAll)}>{t('Combine all')}</button>
		{/if}
		{#each sync.conflicts as item (item.key)}
			{const mine = $derived('next' in item ? item.next! : item.data)}
			{const joins = $derived(combinable(item.kind, mine, item.conflict!.data))}
			<article>
				<h4>{titleOf(item.kind, item.id, mine, item.conflict!.data)}</h4>
				<Versions {item} {mine} />
				{#if item.kind === 'entries' && mine && item.conflict!.data && !joins}<p class="muted">{t('Together these have more than {n} photos, the most for one day. Choose which ones to keep to combine them.', { n: MAX_PHOTOS })}</p>{/if}
				<div class="actions">
					{#if joins}<button class="soft" disabled={working || sync.busy} onclick={() => act(() => resolveCloud(item, 'both'))}>{t('Combine both')}</button>
					{:else if item.kind === 'entries' && mine && item.conflict!.data}<button class="soft" disabled={working || sync.busy} onclick={() => choosePhotos(item, mine)}>{t('Combine and choose photos')}</button>{/if}
					<button class={joins || (item.kind === 'entries' && mine && item.conflict!.data) ? 'quiet' : 'soft'} disabled={working || sync.busy} onclick={() => act(() => resolveCloud(item, 'mine'))}>{t('Keep this device')}</button>
					<button class="quiet" disabled={working || sync.busy} onclick={() => act(() => resolveCloud(item, 'cloud'))}>{t('Keep cloud version')}</button>
				</div>
			</article>
		{/each}
	{/if}
</section>

<Sheet bind:open={askingUpgrade} title={t('Upgrade to Premium Lifetime')}>
	{#if sync.session?.billing}
		<p class="account">{sync.session.email}</p>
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
		<p>{confirmedAccount?.email}</p>
	{/if}
	{#if counts === 'loading'}<p role="status">{t('Comparing with your account…')}</p>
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
	<p>{t('Existing days, photos, custom blocks, medications, goals, safety plan and preferences will sync with this account. Your PIN stays on this device.')}</p>
	<p>{t('If this account already has a journal, the two are combined. A day that is in both keeps the notes, photos and icons of both; for a single value, such as the mood, the last change counts. Settings and goals come from the account.')}</p>
	<p>{t('Use this same account on your other devices.')}</p>
	<p>{t('If this device and the account both have a journal already, you can undo this here for {days} days.', { days: UNDO_DAYS })}</p>
	<p><PrivacyLink /></p>
	<button class="primary" disabled={working} onclick={() => act(async () => { undone = false; await connectCloud(confirmedAccount!.id, moving?.accountId); settings.welcomed = true; confirming = false; })}>{t('Confirm and sync')}</button>
	<button class="quiet" onclick={() => (confirming = false)}>{t('Cancel')}</button>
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
		<button class="primary" disabled={working || sync.busy || !choice.kept.length} onclick={() => act(async () => { await resolveCloud(choice!.item, 'both', $state.snapshot(choice!.kept)); choosing = false; })}>{t('Combine both')}</button>
		<button class="quiet" disabled={working} onclick={() => (choosing = false)}>{t('Cancel')}</button>
		{#if error}<p role="alert">{message(error)}</p>{/if}
	{/if}
</Sheet>

<Sheet bind:open={undoing} title={t('Undo connecting?')}>
	<p>{t('This device goes back to the journal it had before you connected it, and sync stops here.')}</p>
	<p>{t('Whatever you changed here since then leaves this device. Changes that synced stay in your account.')}</p>
	{#if sync.pending}<p role="alert">{t('Some changes have not synced yet, and they would be lost.')}</p>{/if}
	<p>{t('Your account and your other devices keep the combined journal. Connecting again combines them again.')}</p>
	<button class="primary danger" disabled={working || sync.busy} onclick={() => act(async () => { await undoConnect(); undone = true; undoing = false; })}>{t(working ? 'One moment…' : 'Put it back')}</button>
	<button class="quiet" disabled={working} onclick={() => (undoing = false)}>{t('Cancel')}</button>
	{#if error}<p role="alert">{message(error)}</p>{/if}
</Sheet>

<style>
	.undo { margin-top: 12px; padding-top: 4px; border-top: 1px solid var(--line); }
	.cloud { padding: 18px; }
	.heading, .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
	.heading { justify-content: space-between; }
	h2 { margin: 0; font-size: 1rem; }
	h3 { font-size: 0.94rem; }
	h4 { margin: 0 0 10px; overflow-wrap: anywhere; }
	p { margin: 10px 0; font-size: 0.875rem; }
	.badge, .muted { color: var(--muted); font-size: 0.78rem; }
	.badge { border-radius: 20px; padding: 3px 9px; background: var(--inset); }
	.account { font-weight: 600; overflow-wrap: anywhere; }
	.actions { margin-top: 12px; }
	article { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
	dl { margin: 0 0 16px; padding: 4px 14px; border-radius: 12px; background: var(--inset); font-size: 0.875rem; }
	dl div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; }
	dl div + div { border-top: 1px solid var(--line); }
	dd { margin: 0; font-weight: 600; white-space: nowrap; }
	.photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px; }
	.photos button { position: relative; aspect-ratio: 1; padding: 0; border: 0; border-radius: 12px; background: var(--tile); }
	.photos button:disabled { opacity: 0.45; }
	.photos [aria-pressed='true'] { outline: 3px solid var(--accent-strong); outline-offset: 1px; }
	.photos i { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--accent-strong); color: var(--on-accent); }
	.problem { color: var(--text); border-left: 3px solid var(--accent-strong); padding-left: 10px; }
</style>
