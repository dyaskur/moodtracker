import { Capacitor } from '@capacitor/core';
import { MediaQuery } from 'svelte/reactivity';

/** Chrome's offer to install the app. TypeScript doesn't know it, and Safari and Firefox don't send it. */
interface InstallPrompt extends Event {
	prompt(): Promise<unknown>;
}

let offer = $state.raw<InstallPrompt>();
let installed = $state(Capacitor.isNativePlatform());
let explaining = $state(false);
const standalone = new MediaQuery('display-mode: standalone');

addEventListener('beforeinstallprompt', (event) => {
	event.preventDefault(); // the app asks at a better moment
	offer = event as InstallPrompt;
});
addEventListener('appinstalled', () => { installed = true; });

/** Every browser on an iPhone or iPad. Their Home Screen apps start empty: days logged in the browser don't move along. */
export const iPhone = 'standalone' in navigator && navigator.maxTouchPoints > 0;

export const install = {
	get done() { return installed || standalone.current; },
	/** Whether this browser is known to be able to. Others may have it in a menu. */
	get possible() { return !this.done && (iPhone || !!offer); },
	/** The sheet with the steps, for browsers that can't ask by themselves. */
	get explaining() { return explaining; },
	set explaining(open) { explaining = open; },
	ask() {
		if (!offer) explaining = true;
		offer?.prompt();
		offer = undefined; // it works only once
	}
};
