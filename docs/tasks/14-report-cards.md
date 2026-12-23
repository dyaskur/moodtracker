# 14 Report cards

After this task the monthly report has DailyBean's four cards below the daily chart.

![Monthly report](../ref/mock-report.png)

DailyBean's version: [dailybean-report.jpg](../ref/dailybean-report.jpg).

Each card is a component in `src/lib/report/` that takes a list of days. The annual report then uses the same cards with a year of days.

## The cards

- Mood Flow draws a line through the mood of each rated day, with a dot per day and five coloured dots as the scale on the left. Label days 1, 6, 11, 16, 21, 26 and 31. The line connects across days without a mood, and only rated days get a dot.
- Mood Bar shows five beans with their share in percent, and one bar in the same proportions. The most frequent mood is larger with a green label, and so are moods tied with it. A mood that never occurred is grey with 0%.
- Frequently Recorded shows the three most logged icons with "×19". "More" opens a sheet with the full list.
- Best & Worst shows three icons for "When you were feeling good…" and three for "When you were feeling bad…". Each has the average mood of the days with that icon, next to a star in the colour of the nearest mood.

## Calculations

Add these to `src/lib/stats.ts`. The tests below define the results.

- `percentages(counts)` always adds up to 100. Round every share down, then give the missing points to the largest remainders, first one first.
- `topIcons(days)` counts icons, most frequent first.
- `bestAndWorst(days)` compares each icon's average mood with the average of all rated days. An icon needs 3 rated days. Best holds only icons at least 0.1 above the overall average, worst only those at least 0.1 below it, at most three each. A smaller difference doesn't show in the numbers on the card, and icons logged almost every day would be called good or bad for no reason.

`src/lib/stats.test.ts`

```ts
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
```

## Too little data

Show the title and one line in place of the card.

| Card | Needs | Line |
| --- | --- | --- |
| Mood Flow | 2 rated days | "Log 2 days to see your flow." |
| Mood Bar | 1 rated day | "Rate a day to see your mix of moods." |
| Frequently Recorded | 1 icon | "Log an icon to see what comes up most." |
| Best & Worst | one icon with 3 rated days and a difference | "No icon goes with better or worse days yet. Each one needs 3 rated days." |

## Done when

- [x] `npm test` passes.
- [x] The four cards match the picture in light and dark.
- [x] A month with one logged day, and a month with none, show no broken chart and no "NaN".
- [x] An icon renamed in Customize shows its new name, and a hidden one still appears.
