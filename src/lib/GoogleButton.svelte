<script lang="ts">
	import { Browser } from '@capacitor/browser';
	import BusyButton from './BusyButton.svelte';
	import { loginAddress } from './app-login.ts';
	import { native } from './cloud-api.ts';
	import { pickAccount } from './google-login.ts';
	import { showLogin } from './signed-in.ts';
	import { t } from './text.ts';
	let { look }: { look: 'primary' | 'soft' } = $props();

	let busy = $state(false);
	async function login() {
		busy = true;
		try {
			const picked = await pickAccount();
			if (picked === 'connected') await showLogin(picked);
			else if (picked === 'unavailable') await Browser.open({ url: await loginAddress() });
		} catch { await showLogin('login_failed'); }
		finally { busy = false; }
	}
</script>

{#if native}
	<BusyButton {look} {busy} onclick={login}>{t(busy ? 'Signing in…' : 'Continue with Google')}</BusyButton>
{:else}
	<a class={look} href="/api/auth/google">{t('Continue with Google')}</a>
{/if}

<style>
	a.soft { text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
</style>
