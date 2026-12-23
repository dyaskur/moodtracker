# 08 Sleep

After this task a day holds when the person slept, naps included.

![Sleep on the entry page](../ref/mock-entry.png)

DailyBean's version: [dailybean-sleep.jpg](../ref/dailybean-sleep.jpg).

## Build

1. Add `sleepMinutes(periods)` to `src/lib/stats.ts`. When the end is earlier than the start, the sleep crossed midnight.
2. Build `src/lib/blocks/Sleep.svelte`.
3. Add the chip to the day card: "7h 30m sleep", or "No sleep".

`src/lib/stats.test.ts`

```ts
import { expect, test } from 'vitest';
import { sleepMinutes } from './stats.ts';

test('sleep crosses midnight and adds naps', () => {
	expect(sleepMinutes([{ start: '23:30', end: '07:00' }])).toBe(450);
	expect(sleepMinutes([{ start: '01:20', end: '08:50' }])).toBe(450);
	expect(sleepMinutes([{ start: '23:00', end: '04:15' }, { start: '13:00', end: '14:00' }])).toBe(375);
	expect(sleepMinutes([])).toBe(0);
});
```

The block now asks only for the hours, and what follows is what it does after "Enter bedtime and wake-up". [PLAN.md](../PLAN.md#choices-you-may-want-to-change) says how the two go together.

## How it behaves

- Sleep belongs to the day the person woke up. Say so in small text under the title: "Last night and any naps".
- "+" adds a period. The first one starts with the times of the last logged night, or 23:00 to 07:00 if there is none. Later ones start at 13:00 to 13:30.
- Each period is one field with two `<input type="time">` and a × button. The phone shows its own time wheel and its own 12 or 24 hour clock.
- The total is large and centred, such as "7h 30m".
- While nothing is logged, a "Didn't sleep" button saves `[]`. The card then shows "0h 0m" with a × that goes back to not logged.
- Removing the last period also goes back to not logged.
- If one period is longer than 16 hours, show "That's 18 hours. Check the times." It still saves. Don't mention AM and PM, because many phones use a 24-hour clock.
- Ignore an emptied time field and keep the previous time.

## Done when

- [x] `npm test` passes.
- [x] 23:00 to 04:15 plus 13:00 to 14:00 shows "6h 15m".
- [x] "Didn't sleep" and an untouched day look different on the entry page, on the day card and in the saved data.
