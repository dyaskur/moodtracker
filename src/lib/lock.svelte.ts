import { settings } from './settings.svelte.ts';

const AWAY = 60_000; // a look at another app, or picking a photo, doesn't lock
const DAY = 24 * 60 * 60_000;

let locked = $state(!!settings.pin);
let left = 0; // when the app went to the background

export const lock = {
	get on() { return locked && !!settings.pin; }, // another window can turn the PIN off
	/** Returns whether the PIN was right. The right one also calls off a removal that was asked for. */
	open(pin: string) {
		if (pin !== settings.pin) return false;
		settings.pinEnds = 0;
		locked = false;
		return true;
	},
	/** For a forgotten PIN: it stops working a day from now. Nothing is lost, and someone who only picked up the phone doesn't get in, unless they also move its clock: there is no server that knows the time. */
	forget() { settings.pinEnds = Date.now() + DAY; }
};

/** Call at the start, every minute, and when the app goes to the background or comes back. */
export function checkLock() {
	if (document.visibilityState === 'hidden') {
		left ||= Date.now();
		return;
	}
	if (settings.pinEnds && Date.now() >= settings.pinEnds) {
		settings.pin = '';
		settings.pinEnds = 0;
		locked = false;
	} else if (settings.pin && left && Date.now() - left >= AWAY) locked = true;
	left = 0;
}
