import { expect, test } from 'vitest';
import { bestAndWorst, percentages, sleepMinutes, topIcons } from './stats.ts';

test('sleep crosses midnight and adds naps', () => {
	expect(sleepMinutes([{ start: '23:30', end: '07:00' }])).toBe(450);
	expect(sleepMinutes([{ start: '01:20', end: '08:50' }])).toBe(450);
	expect(sleepMinutes([{ start: '23:00', end: '04:15' }, { start: '13:00', end: '14:00' }])).toBe(375);
	expect(sleepMinutes([])).toBe(0);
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
