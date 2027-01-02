import { expect, test } from 'vitest';
import type { Block, Entry } from './db.ts';
import { parseWidgetGoalAction, showsMood, widgetMood, widgetRoute, widgetSnapshot, widgetState } from './widget.ts';

test('the five widget targets follow the entry scale', () => {
	for (let mood = 1; mood <= 5; mood++) expect(widgetMood('starmood://checkin/' + mood)).toBe(mood);
});

test('ignore unrelated and malformed launches', () => {
	for (const url of ['https://checkin/4', 'starmood://other/5', 'starmood://checkin/0',
		'starmood://checkin/6', 'starmood://checkin/3?date=yesterday', 'starmood://checkin/12', ''])
		expect(widgetMood(url)).toBeUndefined();
});

test('the widget learns the mood only when the person shows it', () => {
	expect(widgetState('2026-12-30', undefined, true)).toEqual({ date: '', mood: 0 });
	expect(widgetState('2026-12-30', 4, true)).toEqual({ date: '2026-12-30', mood: 4 });
	expect(widgetState('2026-12-30', 4, false)).toEqual({ date: '2026-12-30', mood: 0 });
	expect(showsMood({ widgetMood: null, pin: '' })).toBe(true);
	expect(showsMood({ widgetMood: null, pin: '1234' })).toBe(false);
	expect(showsMood({ widgetMood: true, pin: '1234' })).toBe(true);
	expect(showsMood({ widgetMood: false, pin: '' })).toBe(false);
});

test('widget quick-action and history links resolve safely', () => {
	expect(widgetRoute('starmood://open/mood')).toBe('/entry');
	expect(widgetRoute('starmood://open/meds')).toBe('/entry#block-meds');
	expect(widgetRoute('starmood://open/sleep')).toBe('/entry#block-sleep');
	expect(widgetRoute('starmood://open/note')).toBe('/entry#block-note');
	expect(widgetRoute('starmood://open/goals')).toBe('/entry#block-dailyGoals');
	expect(widgetRoute('starmood://open/day/2026-12-30')).toBe('/entry?date=2026-12-30');
	for (const bad of [
		'starmood://open/settings',
		'starmood://open/day/2026-02-30',
		'starmood://open/day/2026-12-30?x=1',
		'https://starmood.gj.lc/entry',
		''
	]) expect(widgetRoute(bad)).toBeUndefined();
});

test('widget snapshot includes daily goals and 28-day history while respecting mood privacy', () => {
	const entries = new Map<string, Entry>([
		['2026-12-30', { date: '2026-12-30', mood: 5, scales: {}, icons: [], note: '', photos: [], dailyGoals: ['g1'], updatedAt: 1 }],
		['2026-12-28', { date: '2026-12-28', mood: 2, scales: {}, icons: [], note: '', photos: [], updatedAt: 1 }]
	]);
	const blocks: Block[] = [{
		id: 'dailyGoals',
		name: 'Daily Goals',
		kind: 'dailyGoals',
		order: 0,
		icons: [],
		tasks: [
			{ id: 'g1', name: 'Water', emoji: '💧', from: '2026-12-01' },
			{ id: 'g2', name: 'Walk', emoji: '👟', from: '2026-12-30', until: '2026-12-31', once: true },
			{ id: 'g3', name: 'Old', emoji: '🌱', from: '2026-12-01', until: '2026-12-30' }
		]
	}];

	const shown = widgetSnapshot('2026-12-30', entries, blocks, true, 'garden');
	expect(shown.logged).toBe(true);
	expect(shown.mood).toBe(5);
	expect(shown.showMood).toBe(true);
	expect(shown.beans).toBe('garden');
	expect(shown.goals).toEqual([
		{ id: 'g1', name: 'Water', emoji: '💧', done: true, once: false },
		{ id: 'g2', name: 'Walk', emoji: '👟', done: false, once: true }
	]);
	expect(shown.history).toHaveLength(28);
	expect(shown.history[0].date).toBe('2026-12-03');
	expect(shown.history[27]).toEqual({ date: '2026-12-30', logged: true, mood: 5 });
	expect(shown.history[25]).toEqual({ date: '2026-12-28', logged: true, mood: 2 });
	expect(shown.history[26]).toEqual({ date: '2026-12-29', logged: false, mood: 0 });

	const hidden = widgetSnapshot('2026-12-30', entries, blocks, false);
	expect(hidden.logged).toBe(true);
	expect(hidden.mood).toBe(0);
	expect(hidden.showMood).toBe(false);
	expect(hidden.history[27]).toEqual({ date: '2026-12-30', logged: true, mood: 0 });
	expect(hidden.history[25]).toEqual({ date: '2026-12-28', logged: true, mood: 0 });
});

test('widget goal actions are validated strictly', () => {
	expect(parseWidgetGoalAction({ key: '2026-12-30|g1', id: 'g1', date: '2026-12-30', done: true, seq: 1, at: 1700000000000 }))
		.toEqual({ key: '2026-12-30|g1', id: 'g1', date: '2026-12-30', done: true, seq: 1, at: 1700000000000 });
	for (const bad of [
		null,
		{ key: '', id: 'g1', date: '2026-12-30', done: true, seq: 1, at: 1 },
		{ key: 'k', id: 'g1', date: '2026-02-30', done: true, seq: 1, at: 1 },
		{ key: 'k', id: 'g1', date: '2026-12-30', done: 'yes', seq: 1, at: 1 },
		{ key: 'k', id: 'g1', date: '2026-12-30', done: true, seq: 0, at: 1 },
		{ key: 'k', id: 'g1', date: '2026-12-30', done: true, at: 1 },
		{ key: 'k', id: 'g1', date: '2026-12-30', done: true, seq: 1, at: 0 }
	]) expect(parseWidgetGoalAction(bad)).toBeUndefined();
});
