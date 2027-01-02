import { addDays, fromKey, toKey } from './dates.ts';
import { toHex, type Colour, type Tint } from './colours.ts';
import { scheduled } from './daily-goals.ts';
import type { Block, Entry, Mood } from './db.ts';
import type { Theme } from './themes.ts';

export type WidgetKind = 'checkin' | 'badge' | 'goals' | 'strip' | 'quick';

export interface WidgetColors {
	card: string;
	chip: string;
	text: string;
	muted: string;
	accent: string;
	onAccent: string;
	faint: string;
}

export interface WidgetPalette {
	mode: 'system' | 'light' | 'dark';
	light: WidgetColors;
	dark: WidgetColors;
}

export interface WidgetGoal {
	id: string;
	name: string;
	emoji: string;
	done: boolean;
	once: boolean;
}

export interface WidgetDay {
	date: string;
	logged: boolean;
	mood: number;
}

export interface WidgetSnapshot {
	date: string;
	logged: boolean;
	mood: number;
	showMood: boolean;
	beans: Theme;
	palette?: WidgetPalette;
	goals: WidgetGoal[];
	history: WidgetDay[];
}

export interface WidgetGoalAction {
	key: string;
	id: string;
	date: string;
	done: boolean;
	seq: number;
	at: number;
}

/** What the widget may know. Mood 0 only says that the day has one. */
export const widgetState = (today: string, mood: Mood | undefined, visible: boolean) => ({ date: mood ? today : '', mood: mood && visible ? mood : 0 });
export const showsMood = ({ widgetMood, pin }: { widgetMood: boolean | null; pin: string }) => widgetMood ?? !pin;

/** Full snapshot shared with all Android home-screen widgets. Mood numbers stay 0 when mood visibility is off. */
export function widgetSnapshot(
	today: string,
	entries: ReadonlyMap<string, Entry>,
	blocks: readonly Block[],
	visible: boolean,
	beans: Theme = 'stars',
	palette?: WidgetPalette
): WidgetSnapshot {
	const todayEntry = entries.get(today);
	const todayMood = todayEntry?.mood;
	const goalBlock = blocks.find((block) => block.kind === 'dailyGoals');
	const done = new Set(todayEntry?.dailyGoals ?? []);
	const goals: WidgetGoal[] = goalBlock && !goalBlock.hidden
		? scheduled(goalBlock, today).map(({ id, name, emoji, once }) => ({ id, name, emoji, done: done.has(id), once: !!once }))
		: [];
	const history: WidgetDay[] = Array.from({ length: 28 }, (_, i) => {
		const date = addDays(today, i - 27);
		const mood = entries.get(date)?.mood;
		return { date, logged: !!mood, mood: mood && visible ? mood : 0 };
	});
	return {
		date: today,
		logged: !!todayMood,
		mood: todayMood && visible ? todayMood : 0,
		showMood: visible,
		beans,
		...(palette && { palette }),
		goals,
		history
	};
}

/** Resolves both light and dark widget hex palettes from app.css for the chosen app colour (including custom hues). */
export function readWidgetPalette(mode: 'system' | 'light' | 'dark', colour: { id: Colour } & Tint): WidgetPalette | undefined {
	if (typeof document === 'undefined') return undefined;
	const sample = (scheme: 'light' | 'dark'): WidgetColors => {
		const el = document.createElement('div');
		el.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;transition:none';
		el.dataset.theme = scheme;
		el.dataset.colour = colour.id;
		el.style.setProperty('--hue', `${colour.hue}`);
		el.style.setProperty('--strength', `${colour.strength}`);
		document.body.appendChild(el);
		const resolve = (expr: string) => {
			el.style.color = expr;
			return toHex(getComputedStyle(el).color);
		};
		try {
			return {
				card: resolve(scheme === 'light' ? 'var(--bg)' : 'var(--card)'),
				chip: resolve('var(--soft)'),
				text: scheme === 'light' ? '#333632' : '#edeeea',
				muted: scheme === 'light' ? '#6a6e67' : '#a3a69f',
				accent: resolve('var(--accent-strong)'),
				onAccent: resolve('var(--on-accent)'),
				faint: resolve('var(--faint)')
			};
		} finally {
			el.remove();
		}
	};
	return { mode, light: sample('light'), dark: sample('dark') };
}

/** Widget links may also come from other apps. Never write a mood on receipt. */
export function widgetMood(url: string): Mood | undefined {
	const match = /^starmood:\/\/checkin\/([1-5])$/.exec(url);
	return match ? Number(match[1]) as Mood : undefined;
}

const ROUTES: Record<string, string> = {
	mood: '/entry',
	meds: '/entry#block-meds',
	sleep: '/entry#block-sleep',
	note: '/entry#block-note',
	goals: '/entry#block-dailyGoals'
};

/** Safe navigation targets opened from home-screen widgets. */
export function widgetRoute(url: string): string | undefined {
	const open = /^starmood:\/\/open\/(mood|meds|sleep|note|goals)$/.exec(url);
	if (open) return ROUTES[open[1]];
	const day = /^starmood:\/\/open\/day\/(\d{4}-\d{2}-\d{2})$/.exec(url);
	if (!day) return undefined;
	const date = day[1];
	return toKey(fromKey(date)) === date ? `/entry?date=${date}` : undefined;
}

export function parseWidgetGoalAction(raw: unknown): WidgetGoalAction | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const a = raw as Record<string, unknown>;
	if (typeof a.key !== 'string' || !a.key || typeof a.id !== 'string' || !a.id || typeof a.done !== 'boolean') return undefined;
	if (typeof a.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.date) || toKey(fromKey(a.date)) !== a.date) return undefined;
	if (typeof a.seq !== 'number' || !Number.isSafeInteger(a.seq) || a.seq <= 0) return undefined;
	if (typeof a.at !== 'number' || !Number.isSafeInteger(a.at) || a.at <= 0) return undefined;
	return { key: a.key, id: a.id, date: a.date, done: a.done, seq: a.seq, at: a.at };
}
