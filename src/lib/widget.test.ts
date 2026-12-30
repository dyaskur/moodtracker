import { expect, test } from 'vitest';
import { showsMood, widgetMood, widgetState, widgetSupport } from './widget.ts';

test('the five widget targets follow the entry scale', () => {
	for (let mood = 1; mood <= 5; mood++) expect(widgetMood('moodtracker://checkin/' + mood)).toBe(mood);
});

test('ignore unrelated and malformed launches', () => {
	for (const url of ['https://checkin/4', 'moodtracker://other/5', 'moodtracker://checkin/0',
		'moodtracker://checkin/6', 'moodtracker://checkin/3?date=yesterday', 'moodtracker://checkin/12', ''])
		expect(widgetMood(url)).toBeUndefined();
});

test('the widget learns the mood only when the person shows it', () => {
	expect(widgetState('2026-12-30', undefined, true)).toEqual({ date: '', mood: 0 });
	expect(widgetState('2026-12-30', undefined, false)).toEqual({ date: '', mood: 0 });
	for (const mood of [1, 2, 3, 4, 5] as const) {
		expect(widgetState('2026-12-30', mood, true)).toEqual({ date: '2026-12-30', mood });
		expect(widgetState('2026-12-30', mood, false)).toEqual({ date: '2026-12-30', mood: 0 });
	}
	expect(showsMood({ widgetMood: null, pin: '' })).toBe(true);
	expect(showsMood({ widgetMood: null, pin: '1234' })).toBe(false);
	expect(showsMood({ widgetMood: true, pin: '1234' })).toBe(true);
	expect(showsMood({ widgetMood: false, pin: '' })).toBe(false);
});

test('Android and iOS both share widget state, while only Android can pin widgets', () => {
	expect(widgetSupport('android')).toEqual({ available: true, canPin: true });
	expect(widgetSupport('ios')).toEqual({ available: true, canPin: false });
	expect(widgetSupport('web')).toEqual({ available: false, canPin: false });
});
