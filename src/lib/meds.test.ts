import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import type { Entry, Med } from './db.ts';
import { currentOn, doseChanges, logMed } from './meds.ts';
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

test('a dose changes on the first day it was logged that way', () => {
	const day = (date: string, dose: string, of = 1): Entry => ({ date, scales: {}, meds: { li: { dose, taken: 0, of } }, icons: [], note: '', photos: [], updatedAt: 0 });
	const without = { ...day('2026-12-05', ''), meds: undefined };
	const all = [day('2026-12-08', '900 mg'), day('2026-11-30', '300 mg'), day('2026-11-02', '600 mg'), day('2026-12-01', '600 mg'), day('2026-12-03', '600MG'), day('2026-12-04', ''), without, day('2026-12-09', '900 mg', 2), day('2026-12-10', '900 mg', 0)]; // in the order they were logged
	const from = (first: string) => all.filter(({ date }) => date >= first).sort((a, b) => (a.date < b.date ? -1 : 1));
	expect(doseChanges('li', from('2026-12-01'), all)).toEqual(['2026-12-01', '2026-12-08', '2026-12-09', '2026-12-10']); // the 1st differs from November
	expect(doseChanges('li', from('2026-12-02'), all)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10']);
	expect(doseChanges('li', from('2026-12-08'), all)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10']); // the day before has no dose, and the one before that has
	expect(doseChanges('li', from('2026-11-02'), all)).toEqual(['2026-11-30', '2026-12-01', '2026-12-08', '2026-12-09', '2026-12-10']); // the first one ever is no change
	expect(doseChanges('li', [], all)).toEqual([]);
});

test('a dose taken as needed and taken back leaves nothing behind', async () => {
	await saveMeds([asNeeded]);
	await logMed('2026-12-23', asNeeded, 1);
	await logMed('2026-12-23', asNeeded, 0);
	expect(entries.has('2026-12-23')).toBe(false);
});
