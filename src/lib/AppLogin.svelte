<script lang="ts">
	import { onMount } from 'svelte';
	import { App } from '@capacitor/app';
	import { Browser } from '@capacitor/browser';
	import { goto } from '$app/navigation';
	import { finishLogin } from './app-login.ts';
	import { checkSession, synchronize } from './sync.ts';

	// Listens for the phone's browser sending the person back after Google.
	onMount(() => {
		async function receive(link: string) {
			const result = await finishLogin(link);
			if (!result) return;
			void Browser.close().catch(() => {}); // iOS leaves it open
			if (result === 'connected') await checkSession().catch(() => {}); // Settings checks again and shows any problem
			await goto(`/settings?sync=${result}`, { replace: true });
			if (result === 'connected') void synchronize(); // continues a journal that was already connected
		}
		const listener = App.addListener('appUrlOpen', ({ url }) => void receive(url));
		void App.getLaunchUrl().then((launch) => { if (launch) void receive(launch.url); });
		return () => void listener.then((handle) => handle.remove());
	});
</script>
