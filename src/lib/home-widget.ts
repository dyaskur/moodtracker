import { Capacitor, registerPlugin } from '@capacitor/core';
import { widgetSupport } from './widget.ts';

/** Our native Android and iOS plugin that shares today's mood state with the Home Screen widget. */
export const HomeWidget = registerPlugin<{
	add(): Promise<{ asked: boolean }>;
	openSettings(): Promise<void>;
	show(state: { date: string; mood: number }): Promise<void>;
}>('HomeWidget');

const support = widgetSupport(Capacitor.getPlatform());
export const hasHomeWidget = support.available;
export const canPinWidget = support.canPin;
