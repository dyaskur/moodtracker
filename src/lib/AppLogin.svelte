<script lang="ts">
	import { onMount } from 'svelte';
	import { App } from '@capacitor/app';
	import { Browser } from '@capacitor/browser';
	import { finishLogin } from './app-login.ts';
	import { showLogin } from './signed-in.ts';

	// Listens for the phone's browser sending the person back after Google.
	onMount(() => {
		async function receive(link: string) {
			const result = await finishLogin(link);
			if (!result) return;
			void Browser.close().catch(() => {}); // iOS leaves it open
			await showLogin(result);
		}
		const listener = App.addListener('appUrlOpen', ({ url }) => void receive(url));
		void App.getLaunchUrl().then((launch) => { if (launch) void receive(launch.url); });
		return () => void listener.then((handle) => handle.remove());
	});
</script>
