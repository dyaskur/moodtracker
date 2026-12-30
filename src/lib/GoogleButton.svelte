<script lang="ts">
	import { Browser } from '@capacitor/browser';
	import { goto } from '$app/navigation';
	import { loginAddress } from './app-login.ts';
	import { native } from './cloud-api.ts';
	import { t } from './text.ts';
	let { look }: { look: 'primary' | 'soft' } = $props();

	async function login() {
		try { await Browser.open({ url: await loginAddress() }); }
		catch { await goto('/settings?sync=login_failed', { replace: true }); }
	}
</script>

{#if native}
	<button class={look} onclick={login}>{t('Continue with Google')}</button>
{:else}
	<a class={look} href="/api/auth/google">{t('Continue with Google')}</a>
{/if}

<style>
	a.soft { text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
</style>
