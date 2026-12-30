import { Capacitor, registerPlugin } from '@capacitor/core';

/** Our own Android code. iOS has the widget, but not this yet. */
export const HomeWidget = registerPlugin<{
	add(): Promise<{ asked: boolean }>;
	openSettings(): Promise<void>;
	show(state: { date: string; mood: number }): Promise<void>;
}>('HomeWidget');
export const hasHomeWidget = Capacitor.getPlatform() === 'android';
