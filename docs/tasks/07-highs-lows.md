# 07 Highs & lows

After this task each day can hold the strongest elevated, depressed, irritable and anxious level it reached. This is the main difference from DailyBean.

![Highs & lows on the entry page](../ref/mock-entry.png)

## Why it works this way

Paper mood charts used in care ask for the highest and the lowest point of the day, and allow both on the same day. They rate irritability and anxiety from 0 to 3. One bean can't show a day that was both high and low, so this block stands next to it. Sources: the [STABLE daily mood chart](https://www.ninapesantemd.com/images/Downloads/Mood_Charting.pdf) and the [NIMH life chart](https://bpb-us-e2.wpmucdn.com/sites.uci.edu/dist/5/5629/files/2025/03/NIMH.Mood_.Diary_.Pt_.Instructions.pdf), whose two moderate levels are joined here.

## Build

1. `src/lib/Level.svelte` draws one level circle: colour from `--{scale}-{level}`, and a mark that grows from a dash to a large dot. The sizes are under `.level` in [mock.css](../ref/mock.css).
2. `src/lib/blocks/Scales.svelte` shows one row per scale in `settings.scales`, or that the day already has a level for, with four levels each. Use real radio inputs, visually hidden inside their labels, so arrow keys and screen readers work.
3. Add the texts below, and the chips on the day card.

`src/lib/levels.ts`

```ts
import type { Scale } from './db.ts';

export const LEVELS = ['None', 'Mild', 'Moderate', 'Severe'];

/** What each level means, shown under the grid after a tap. Index 0 is 'None'. */
export const SCALES: Record<Scale, { label: string; hints: [string, string, string, string] }> = {
	elevated: {
		label: 'Elevated',
		hints: ['no unusual highs.', 'more energy than usual, and the day still went fine.', 'hard to stay on one thing, or other people noticed.', "couldn't manage a usual day, or needed urgent help."]
	},
	depressed: {
		label: 'Depressed',
		hints: ['no unusual lows.', 'low, and still did the usual things.', 'getting things done took real effort.', "couldn't manage a usual day."]
	},
	irritable: {
		label: 'Irritable',
		hints: ['calm with people.', 'easily annoyed, and kept it in.', 'snapped at someone, or had to walk away.', 'anger took over the day.']
	},
	anxious: {
		label: 'Anxious',
		hints: ['no unusual worry.', 'on edge, and still did the usual things.', 'worry got in the way, or something was avoided.', 'panic or fear stopped the day.']
	}
};
```

## How it behaves

- A tap sets the level. A tap on the level that is already set clears it, back to "not logged". A checked radio still fires `click` when tapped, so save on that event and not on `change`.
- Space does nothing on a checked radio, so let Backspace clear a level for people who use a keyboard.
- The line under the grid explains the last tapped level, such as "Moderate: getting things done took real effort." Before the first tap it says "Pick the strongest it got today."
- While nothing is logged, the card header shows an "All none" button that sets every row to None. A steady day then takes one tap, and the chart can tell it from a day that wasn't logged.
- When Elevated and Depressed are both above None, a checkbox asks whether they came at the same time. It is saved as `mixed: true`, and goes away with either level.
- The day card shows one chip per level from mild up. If everything logged is None, it shows a single chip, "Steady day".

## Done when

- [x] The block matches the picture in light and dark, and the four levels are easy to tell apart in grey.
- [x] One day can hold both Elevated mild and Depressed moderate.
- [x] A mixed day shows in the day card, the daily chart, the spreadsheet and the backup, and stops being one when either level goes back to None.
- [x] Clearing a level leaves no trace of it in the saved day, while None is saved as `0`.
- [x] The whole grid works with only a keyboard.
