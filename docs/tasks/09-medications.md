# 09 Medications

After this task the person keeps a medication list and ticks off each dose with one tap.

![Medication list and the add sheet](../ref/mock-medications.png)

## The list

`/medications` opens from Settings, and from an "Add a medication" button in the empty entry block.

- The add and edit sheet has a name, a dose as free text, how often (as needed, or 1 to 4 a day), and an optional start date.
- Below the current ones, a "Stopped" group lists the rest with a "Start again" button.
- Editing a dose changes it from now on. Say so in the sheet: "Days you already logged keep the old dose."
- "Stop" sets `until` to today. "Start again" moves that time to `pauses`, so the days in between never count as missed. "Delete" appears only for a medication no day has ever used.
- Never calculate with the dose text. "1,5 mg" and "half a tablet" would turn into wrong numbers, so show "300 mg ×3".

## The entry block

![Medications on the entry page](../ref/mock-entry.png)

`src/lib/blocks/Meds.svelte` lists the medications that were current on that date, plus any the day already has.

- A scheduled one shows one circle per dose. Tapping circle 2 of 3 means two were taken. Tapping the last filled one takes it back.
- One taken as needed shows minus, a number and plus.
- "Take all" fills every scheduled dose.
- A line below says "3 of 4 doses taken", with "Clear" to go back to not logged. It counts scheduled doses only.
- The day card shows the same count as a chip, "Meds 3/4".

The first tap on a day also writes down the other scheduled medications with 0 taken. A skipped one then shows as missed, and a day nobody logged stays empty.

`src/lib/meds.ts`

```ts
import type { Entry, Med } from './db.ts';
import { saveEntry, store } from './store.svelte.ts';

export const currentOn = (med: Med, date: string) =>
	(!med.from || med.from <= date) && (!med.until || date < med.until) && !med.pauses?.some((pause) => pause.from <= date && date < pause.until);

/** '300 mg · 3 a day'. The dose is free text and may be empty. */
export const plan = (dose: string, perDay: number) => (dose ? `${dose} · ` : '') + (perDay ? `${perDay} a day` : 'as needed');

/** The first tap on a day also writes down the other scheduled medications with 0 taken, so a skipped one counts as missed. */
export function logMed(date: string, med: Med, taken: number) {
	return saveEntry(date, (entry) => {
		const meds = (entry.meds ??= Object.fromEntries(
			store.meds
				.filter((m) => m.perDay && currentOn(m, date))
				.map((m) => [m.id, { dose: m.dose, taken: 0, of: m.perDay }])
		));
		meds[med.id] = { ...(meds[med.id] ?? { dose: med.dose, of: med.perDay }), taken };
		// Nobody misses a dose that is taken only when needed, so 0 of those is the same as not logged.
		if (!taken && !meds[med.id].of) delete meds[med.id];
		if (!Object.keys(meds).length) delete entry.meds;
	});
}

/** Adds up a logged day. Only scheduled doses can be missed, so the ones taken as needed are counted apart. */
export function doses(meds: NonNullable<Entry['meds']>) {
	const total = { taken: 0, of: 0, asNeeded: 0 };
	for (const { taken, of } of Object.values(meds)) {
		if (of) total.taken += taken;
		else total.asNeeded += taken;
		total.of += of;
	}
	return total;
}
```

`src/lib/meds.test.ts`

```ts
import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import type { Med } from './db.ts';
import { currentOn, logMed } from './meds.ts';
import { entries, saveMeds } from './store.svelte.ts';

const lithium: Med = { id: 'li', name: 'Lithium', dose: '300 mg', perDay: 3, order: 0 };
const lamotrigine: Med = { id: 'la', name: 'Lamotrigine', dose: '100 mg', perDay: 1, from: '2026-12-10', order: 1 };
const asNeeded: Med = { id: 'hy', name: 'Hydroxyzine', dose: '25 mg', perDay: 0, order: 2 };

test('one tap also records the skipped ones, and a new dose leaves old days alone', async () => {
	await saveMeds([lithium, lamotrigine, asNeeded]);
	await logMed('2026-12-21', lithium, 2);
	expect(entries.get('2026-12-21')?.meds).toEqual({ li: { dose: '300 mg', taken: 2, of: 3 }, la: { dose: '100 mg', taken: 0, of: 1 } });

	await saveMeds([{ ...lithium, dose: '400 mg' }, lamotrigine, asNeeded]);
	await logMed('2026-12-22', asNeeded, 1);
	expect(entries.get('2026-12-21')?.meds?.li.dose).toBe('300 mg');
	expect(entries.get('2026-12-22')?.meds?.li).toEqual({ dose: '400 mg', taken: 0, of: 3 });
	expect(entries.get('2026-12-22')?.meds?.hy).toEqual({ dose: '25 mg', taken: 1, of: 0 });
});

test('start and stop dates decide which days ask for it', async () => {
	expect(['2026-12-09', '2026-12-10'].map((d) => currentOn(lamotrigine, d))).toEqual([false, true]);
	const stopped = { ...lithium, until: '2026-12-22' };
	expect(['2026-12-21', '2026-12-22'].map((d) => currentOn(stopped, d))).toEqual([true, false]);
	const startedAgain = { ...lithium, pauses: [{ from: '2026-12-10', until: '2026-12-12' }, { from: '2026-12-22', until: '2026-12-23' }] };
	expect(['09', '10', '11', '12', '21', '22', '23'].filter((d) => !currentOn(startedAgain, `2026-12-${d}`))).toEqual(['10', '11', '22']);
});

test('a dose taken as needed and taken back leaves nothing behind', async () => {
	await saveMeds([asNeeded]);
	await logMed('2026-12-23', asNeeded, 1);
	await logMed('2026-12-23', asNeeded, 0);
	expect(entries.has('2026-12-23')).toBe(false);
});
```

## Done when

- [x] `npm test` passes.
- [x] Both parts match the pictures in light and dark.
- [x] A medication stopped today no longer shows on an empty entry for today, and still shows last week.
- [x] A medication that was logged once offers Stop and no Delete.
- [x] "Clear" leaves nothing about medications in the saved day.
