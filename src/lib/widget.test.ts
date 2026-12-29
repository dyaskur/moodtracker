import { expect, test } from 'vitest';
import { widgetMood } from './widget.ts';

test('the five widget targets follow the entry scale', () => {
	for (let mood = 1; mood <= 5; mood++) expect(widgetMood('moodtracker://checkin/' + mood)).toBe(mood);
});

test('ignore unrelated and malformed launches', () => {
	for (const url of ['https://checkin/4', 'moodtracker://other/5', 'moodtracker://checkin/0',
		'moodtracker://checkin/6', 'moodtracker://checkin/3?date=yesterday', 'moodtracker://checkin/12', ''])
		expect(widgetMood(url)).toBeUndefined();
});
