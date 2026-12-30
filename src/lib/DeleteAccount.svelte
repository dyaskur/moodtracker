<script lang="ts">
	import { hasPlay, manageSubscription } from './play-store.ts';
	import Sheet from './Sheet.svelte';
	import { deleteCloudAccount, sync } from './sync.ts';
	import { t } from './text.ts';

	let { ondeleted }: { ondeleted: () => void } = $props();
	let account = $state<{ id: string; email: string }>(); // the one that was shown, even if the login changes
	let asking = $state(false);
	let working = $state(false);
	let failed = $state(false);
	const billing = $derived(sync.session?.billing);

	async function remove() {
		working = true;
		failed = false;
		try { await deleteCloudAccount(account!.id); ondeleted(); }
		catch { failed = true; }
		finally { working = false; }
	}
</script>

<button class="quiet" disabled={sync.busy} onclick={() => { account = { id: sync.session!.id, email: sync.session!.email }; failed = false; asking = true; }}>{t('Delete account')}</button>

<Sheet bind:open={asking} title={t('Delete this account?')}>
	<p>{t("This deletes {email} from MoodTracker, with its synced journal, photos and plan. It can't be undone.", { email: account!.email })}</p>
	<p>{t('The journal on this device stays, and so do copies on your other devices.')}</p>
	{#if billing?.expires}
		<p><b>{t("Cancel your subscription in Google Play first. Deleting your account doesn't stop the payments.")}</b></p>
		{#if hasPlay}<button class="soft" onclick={() => void manageSubscription()}>{t('Manage subscription')}</button>{/if}
	{:else if billing?.plan === 'lifetime'}
		<p><b>{t("Your lifetime plan ends too, and can't be moved to a new account.")}</b></p>
	{/if}
	{#if failed}<p role="alert">{t("Your account couldn't be deleted. Check your connection and try again.")}</p>{/if}
	<button class="primary" disabled={working} onclick={remove}>{t('Delete account')}</button>
	<button class="quiet" disabled={working} onclick={() => (asking = false)}>{t('Cancel')}</button>
</Sheet>
