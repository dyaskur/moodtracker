import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { WidgetGoalAction, WidgetKind, WidgetSnapshot } from './widget.ts';

/** Our own Android code. iOS has the widget, but not this yet. */
export const HomeWidget = registerPlugin<{
	add(options?: { kind?: WidgetKind }): Promise<{ asked: boolean }>;
	openSettings(): Promise<void>;
	show(state: { date: string; mood: number }): Promise<void>;
	sync(state: WidgetSnapshot): Promise<void>;
	pending(): Promise<{ actions: WidgetGoalAction[] }>;
	ack(options: { key: string; seq?: number }): Promise<void>;
	addListener(eventName: 'pendingChanged', listenerFunc: () => void): Promise<PluginListenerHandle>;
}>('HomeWidget');
export const hasHomeWidget = Capacitor.getPlatform() === 'android';
