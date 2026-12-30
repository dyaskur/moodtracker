import 'fake-indexeddb/auto';
import { beforeEach, expect, test, vi } from 'vitest';
import { changeGoal } from './daily-goals.ts';
import { addDays } from './dates.ts';
import { db } from './db.ts';
import { settings } from './settings.svelte.ts';
import { entries, load, saveEntry, store } from './store.svelte.ts';
import { importAction, parseAction, watchState } from './wear.ts';

const date = store.today;
const channel = 'paired';
const action = { date, channel, at: 100 };
const walk = { name: 'Walk', emoji: '🚶', daily: true };

beforeEach(async () => {
	await db.delete();
	await db.open();
	await load();
	const receipts = new Map<string, string>();
	vi.stubGlobal('localStorage', { getItem: (k: string) => receipts.get(k) ?? null, setItem: (k: string, v: string) => receipts.set(k, v) });
	Object.assign(settings, { wearChannel: channel, pin: '', widgetMood: null });
});

test('watch receives only the visible state, respecting the PIN default and explicit override', async () => {
	await changeGoal(date, 'walk', walk);
	await saveEntry(date, e => { e.mood = 5; e.note = 'private'; e.dailyGoals = ['walk']; });
	settings.pin = '1234';
	expect(watchState()).toEqual({ channel, date, logged: true, mood: 0, goals: [{ id: 'walk', name: 'Walk', emoji: '🚶', done: true }] });
	settings.widgetMood = true;
	expect(watchState().mood).toBe(5);
	settings.wearChannel = '';
	expect(watchState()).toEqual({ channel: '' });
});

test('a late mood stays on its watch date and preserves the rest of the day', async () => {
	const yesterday = addDays(date, -1);
	await saveEntry(yesterday, e => { e.note = 'keep'; e.dailyGoals = ['walk']; });
	await importAction({ ...action, date: yesterday, mood: 4 });
	await load();
	expect(entries.get(yesterday)).toMatchObject({ mood: 4, note: 'keep', dailyGoals: ['walk'] });
	expect(entries.has(date)).toBe(false);
});

test('duplicate and out-of-order events are ignored per field, even after a phone edit', async () => {
	await changeGoal(date, 'walk', walk);
	const check = { ...action, goal: 'walk', done: true };
	await importAction(check);
	await importAction({ ...action, mood: 3 });
	await importAction({ ...check, at: 101, done: false });
	await importAction(check);
	await saveEntry(date, e => { e.mood = 5; });
	await importAction({ ...action, mood: 3 });
	expect(entries.get(date)?.dailyGoals).toBeUndefined();
	expect(entries.get(date)?.mood).toBe(5);
});

test('a watch paired again starts afresh, even with a slower clock', async () => {
	await importAction({ ...action, mood: 3 });
	settings.wearChannel = 'new';
	await importAction({ ...action, channel: 'new', at: 99, mood: 4 });
	expect(entries.get(date)?.mood).toBe(4);
});

test('revoked pairings and unavailable goals cannot write entries', async () => {
	await importAction({ ...action, channel: 'old', mood: 2 });
	await importAction({ ...action, goal: 'gone', done: true });
	expect(entries.has(date)).toBe(false);
});

test('reject malformed dates, invalid mood and non-boolean goal values', () => {
	for (const fields of [{ date: '2026-02-30', mood: 1 }, { mood: 0 }, { mood: 6 }, { mood: 1.5 }, { goal: 'walk', done: 1 }]) {
		expect(parseAction(JSON.stringify({ ...action, ...fields }))).toBeUndefined();
	}
	expect(parseAction(JSON.stringify({ ...action, mood: 5 }))).toEqual({ ...action, mood: 5 });
});
