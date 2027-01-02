<script lang="ts">
	import BusyButton from './BusyButton.svelte';
	import Sheet from './Sheet.svelte';
	import { deleteCloudAccount, sync } from './sync.ts';
	import { t, type Text } from './text.ts';

	let { disabled = false, ondeleted, onsignedout }: { disabled?: boolean; ondeleted: () => void; onsignedout: () => void } = $props();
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

<button class={['quiet delete', { off: sync.busy || disabled }]} disabled={sync.busy || disabled} onclick={() => { account = { id: sync.session!.id, email: sync.session!.email }; billing = sync.session!.billing; failed = undefined; asking = true; }}>{t('Delete account')}</button>

<Sheet bind:open={asking} title={t('Delete this account?')}>
	<p>{t("This deletes {email} from StarMood, with its synced journal, photos and plan. It can't be undone.", { email: account!.email })}</p>
	<p>{t('The journal on this device stays, and so do copies on your other devices.')}</p>
	{#if billing?.plan === 'lifetime'}
		<p><b>{t("Your lifetime plan ends too, and can't be moved to a new account.")}</b></p>
	{/if}
	{#if failed}<p role="alert">{t(failed)}</p>{/if}
	<BusyButton look="primary" danger busy={working} onclick={remove}>{t(working ? 'Deleting…' : 'Delete account')}</BusyButton>
	<button class="quiet" disabled={working} onclick={() => (asking = false)}>{t('Cancel')}</button>
</Sheet>

<style>
	.delete { color: light-dark(#a8402f, #f0998b); transition: opacity 0.2s; } /* it can't be undone, unlike what is next to it */
	.off { opacity: 0.5; cursor: default; }
</style>
