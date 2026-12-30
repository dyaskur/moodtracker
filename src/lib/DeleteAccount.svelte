<script lang="ts">
	import { hasPlay, manageSubscription } from './play-store.ts';
	import Sheet from './Sheet.svelte';
	import { deleteCloudAccount, sync } from './sync.ts';
	import { t, type Text } from './text.ts';

	let { ondeleted, onsignedout }: { ondeleted: () => void; onsignedout: () => void } = $props();
	let account = $state<{ id: string; email: string }>(); // the one that was shown, even if the login changes
	let asking = $state(false);
	let working = $state(false);
	let failed = $state<Text>();
	let billing = $state<NonNullable<typeof sync.session>['billing']>();

	async function remove() {
		working = true;
		failed = undefined;
		try { await deleteCloudAccount(account!.id); ondeleted(); }
		catch (error) {
			const code = error instanceof Error ? error.message : '';
			if (code === 'login_required') onsignedout();
			else failed = code === 'account_changed' || code === 'account_mismatch' ? 'The signed-in account changed. Close this sheet and confirm the account again.'
				: "Your account couldn't be deleted. Check your connection and try again.";
		}
		finally { working = false; }
	}
</script>

<button class="quiet" disabled={sync.busy} onclick={() => { account = { id: sync.session!.id, email: sync.session!.email }; billing = sync.session!.billing; failed = undefined; asking = true; }}>{t('Delete account')}</button>

<Sheet bind:open={asking} title={t('Delete this account?')}>
	<p>{t("This deletes {email} from MoodTracker, with its synced journal, photos and plan. It can't be undone.", { email: account!.email })}</p>
	<p>{t('The journal on this device stays, and so do copies on your other devices.')}</p>
	{#if billing?.expires}
		<p><b>{t("Cancel your subscription in Google Play first. Deleting your account doesn't stop the payments.")}</b></p>
		{#if hasPlay}<button class="soft" onclick={() => void manageSubscription()}>{t('Manage subscription')}</button>{/if}
	{:else if billing?.plan === 'lifetime'}
		<p><b>{t("Your lifetime plan ends too, and can't be moved to a new account.")}</b></p>
	{/if}
	{#if failed}<p role="alert">{t(failed)}</p>{/if}
	<button class="primary" disabled={working} onclick={remove}>{t('Delete account')}</button>
	<button class="quiet" disabled={working} onclick={() => (asking = false)}>{t('Cancel')}</button>
</Sheet>
