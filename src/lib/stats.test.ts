import { expect, test } from 'vitest';
import { averageTime, bedtime, bestAndWorst, moodsWith, night, percentages, sleepMinutes, sleepSpans, streaks, topIcons } from './stats.ts';

test('sleep crosses midnight and adds naps', () => {
	expect(sleepMinutes([{ start: '23:30', end: '07:00' }])).toBe(450);
	expect(sleepMinutes([{ start: '01:20', end: '08:50' }])).toBe(450);
	expect(sleepMinutes([{ start: '23:00', end: '04:15' }, { start: '13:00', end: '14:00' }])).toBe(375);
	expect(sleepMinutes([])).toBe(0);
	expect(sleepMinutes([{ minutes: 390 }])).toBe(390);
});

test('a bedtime goes back over midnight', () => {
	expect(bedtime('07:00', 450)).toBe('23:30');
	expect(bedtime('09:15', 435)).toBe('02:00');
});

test('percentages always add up to 100', () => {
	expect(percentages([1, 0, 1, 1, 0])).toEqual([34, 0, 33, 33, 0]);
	expect(percentages([4, 6, 6, 4, 1])).toEqual([19, 29, 28, 19, 5]);
	expect(percentages([0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0]);
});

// Ten rated days with an average mood of 3, plus one day without a mood.
const moods = [5, 5, 4, 4, 3, 3, 2, 2, 1, 1] as const;
const days = [
	...moods.map((mood, i) => ({
		mood,
		icons: ['coffee', ...(i < 3 ? ['walk'] : []), ...(i < 2 ? ['party'] : []), ...(i > 6 ? ['conflict'] : [])]
	})),
	{ icons: ['walk'] }
];

test('most recorded icons come first', () => {
	expect(topIcons(days)).toEqual([
		{ id: 'coffee', count: 10 },
		{ id: 'walk', count: 4 },
		{ id: 'conflict', count: 3 },
		{ id: 'party', count: 2 }
	]);
});

test('best and worst need 3 rated days and must differ from the overall average', () => {
	const { best, worst } = bestAndWorst(days);
	expect(best).toEqual([{ id: 'walk', average: 14 / 3 }]); // party has 2 days, coffee equals the average
	expect(worst).toEqual([{ id: 'conflict', average: 4 / 3 }]);
	expect(bestAndWorst([])).toEqual({ best: [], worst: [] });

	// 'shower' is on every day but the best one, so its average is 3 and the overall one 3.05.
	const alike = Array.from({ length: 40 }, (_, i) => ({ mood: i ? 3 : 5, icons: i ? ['shower'] : [] }));
	expect(bestAndWorst(alike)).toEqual({ best: [], worst: [] });
});

test('the usual bedtime is right around midnight and around 6 PM', () => {
	expect(averageTime(['23:00', '01:30'])).toBe('00:15');
	expect(averageTime(['17:00', '19:00'])).toBe('18:00');
	expect(averageTime(['23:50', '23:55', '00:15'])).toBe('00:00');
	expect(averageTime(['06:15'])).toBe('06:15');
});

test('the night is the longest period, wherever it stands in the list', () => {
	expect(night([{ start: '13:00', end: '14:00' }, { start: '23:00', end: '04:15' }])).toEqual({ start: '23:00', end: '04:15' });
	expect(night([])).toBeUndefined();
	expect(night([{ minutes: 450 }])).toBeUndefined(); // nobody knows when
	expect(night([{ start: '13:00', end: '13:30' }])).toBeUndefined(); // only a nap
	expect(night([{ start: '03:00', end: '05:00' }])).toEqual({ start: '03:00', end: '05:00' }); // a short night
	expect(night([{ start: '09:00', end: '16:00' }])).toEqual({ start: '09:00', end: '16:00' }); // after a night shift
});

test('a period lies on a day from 6 PM to 6 PM, and continues at the start when it passes the end', () => {
	expect(sleepSpans({ start: '23:30', end: '07:00' })).toEqual([{ from: 330, to: 780 }]);
	expect(sleepSpans({ start: '13:00', end: '13:30' })).toEqual([{ from: 1140, to: 1170 }]);
	expect(sleepSpans({ start: '17:00', end: '20:00' })).toEqual([{ from: 1380, to: 1440 }, { from: 0, to: 120 }]);
	expect(sleepSpans({ start: '18:00', end: '02:00' })).toEqual([{ from: 0, to: 480 }]);
});

test('an icon is compared with the average of rated days only', () => {
	const mixed = [{ mood: 5, icons: ['walk'] }, { mood: 4, icons: ['walk'] }, { mood: 4, icons: ['walk'] }, { mood: 1, icons: [] }, { icons: ['walk'] }];
	const { counts, average, difference } = moodsWith(mixed, 'walk');
	expect(counts).toEqual([1, 2, 0, 0, 0]);
	expect(average).toBeCloseTo(13 / 3);
	expect(difference).toBeCloseTo(13 / 3 - 14 / 4);
});

test('days in a row wait for today, pass a new year and ignore later days', () => {
	const logged = ['2027-01-02', '2026-12-30', '2026-12-31', '2027-01-01', '2026-12-20', '2026-12-21', '2027-01-09'];
	expect(streaks(logged, '2027-01-02')).toEqual({ current: 4, longest: 4 });
	expect(streaks(logged, '2027-01-03')).toEqual({ current: 4, longest: 4 }); // today isn't logged yet
	expect(streaks(logged, '2027-01-04')).toEqual({ current: 0, longest: 4 });
	expect(streaks([...logged, '2027-01-03'], '2027-01-04')).toEqual({ current: 5, longest: 5 }); // filled in later
	expect(streaks([], '2027-01-04')).toEqual({ current: 0, longest: 0 });
});
