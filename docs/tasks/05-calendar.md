# 05 Calendar

After this task the start page shows the month in beans, with the picked day's card below it.

![Calendar](../ref/mock-calendar.png)

DailyBean's version: [dailybean-calendar.jpg](../ref/dailybean-calendar.jpg).

## The month

Build it in `src/routes/(tabs)/+page.svelte`. Keep the shown month and the picked day in a `<script module>` block, so both are still there after a visit to the entry page.

| Tap | What happens |
| --- | --- |
| A logged day | It is picked: its number gets a grey pill and its card shows below |
| The picked day again, or its card | Its entry opens |
| Today or a past day with nothing logged | Its entry opens, ready to fill in |
| A future day | Nothing. Future days are faded and disabled |
| The month name | A sheet opens with the year, two arrows, twelve months and "This month" |

- Swiping left or right changes the month. Count it as a swipe when the finger moves more than 50 px sideways and more than twice as far sideways as up or down. The calendar never goes past the current month.
- Today has the green ring and green pill. Once logged it shows its bean and keeps the pill.
- When a month opens, pick today if it is logged, otherwise the last logged day of that month.
- If the month has no days, show "Nothing logged this month." If the whole app is empty, show "Tap the bean to log your first day."
- A day that has something logged but no mood shows the empty circle with a small green dot.
- The first weekday follows `settings.weekStart`.
- Circles are 43 px, and shrink where seven don't fit side by side.
- Each day is a button with a full label, such as "Monday, December 21, okay".

## The day card

`src/lib/DayCard.svelte` takes one entry and is a single link to it. The journal uses it too.

- On the left: the bean, and "21 Mon" below it.
- On the right, only the rows that have something: chips, up to ten icons and then "+3", the first four lines of the note, and photos.
- Icons follow the order of the blocks. Hidden icons still show here, because the day used them.
- Tasks 7 to 10 add their own part: "Depressed · mild", "7h sleep", "Meds 4/4" and the photos.

## Sample days

Reports and lists need data to look at. Add this file, and a "Fill 120 sample days" button on the Settings page inside `{#if dev}`, with `dev` from `$app/env`. It never appears in the built app.

`src/lib/sample.ts`

```ts
import { toKey } from './dates.ts';
import { db, type Entry, type Level, type Mood } from './db.ts';
import { entries } from './store.svelte.ts';

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(n)));
const clock = (minutes: number) => new Date(2000, 0, 1, 0, minutes).toTimeString().slice(0, 5);

/** For development: fills the days before today with waves of highs and lows, keeps days that exist, then reloads. */
export async function fillSample(days: number) {
	if (!(await db.meds.count()))
		await db.meds.bulkAdd([
			{ id: 'sample-1', name: 'Lithium', dose: '300 mg', perDay: 3, order: 0 },
			{ id: 'sample-2', name: 'Lamotrigine', dose: '100 mg', perDay: 1, order: 1 }
		]);
	const list: Entry[] = [];
	for (let i = 1; i <= days; i++) {
		if (i % 17 === 0) continue; // some days are never logged
		const now = new Date();
		const date = toKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
		const wave = Math.sin(i / 6) * 2.6; // from -2.6, very low, to 2.6, very high
		const feels = wave > 1 ? ['symptoms.racing-thoughts', 'symptoms.little-sleep', 'emotions.excited'] : wave < -1 ? ['symptoms.low-energy', 'symptoms.brain-fog', 'emotions.tired'] : ['hobbies.walk', 'people.friends', 'emotions.calm'];
		list.push({
			date,
			mood: clamp(3 + wave * 0.9, 1, 5) as Mood,
			scales: { elevated: clamp(wave, 0, 3) as Level, depressed: clamp(-wave, 0, 3) as Level, irritable: clamp(wave - 1, 0, 3) as Level, anxious: clamp(Math.abs(wave) - 0.5, 0, 3) as Level },
			sleep: [{ start: '23:30', end: clock(1410 + 450 - wave * 95) }],
			meds: { 'sample-1': { dose: '300 mg', taken: i % 9 === 0 ? 2 : i % 13 === 0 ? 0 : 3, of: 3 }, 'sample-2': { dose: '100 mg', taken: 1, of: 1 } },
			icons: [...feels, i % 2 ? 'self-care.shower' : 'weather.rainy'],
			note: i % 3 ? '' : 'Slow start, but the walk helped.',
			photos: [],
			updatedAt: Date.now()
		});
	}
	await db.entries.bulkPut(list.filter((entry) => !entries.has(entry.date)));
	location.reload();
}
```

## Done when

- [ ] The calendar matches the picture in light and dark, with sample days filled in.
- [ ] February 2026 has 4 rows with Sunday first and 5 with Monday first. August 2026 has 6 rows either way.
- [ ] Swiping changes the month, and scrolling up and down still works when the finger starts on a bean.
- [ ] After logging a day and going back, the same month and day are still showing.
- [ ] At 320 px wide the seven columns fit without touching.
