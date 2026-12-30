import { Capacitor, registerPlugin } from '@capacitor/core';

const Appearance = registerPlugin<{
	setTheme(options: { theme: 'system' | 'light' | 'dark' }): Promise<void>;
}>('Appearance');

/** Keeps the iOS status bar, keyboard and system sheets aligned with the app's chosen theme. */
export function syncNativeTheme(theme: 'system' | 'light' | 'dark') {
	if (Capacitor.getPlatform() === 'ios') Appearance.setTheme({ theme }).catch(() => {});
}
