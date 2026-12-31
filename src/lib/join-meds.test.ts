import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { makeBackup, readBackup, restore } from './backup.ts';
import { validCloudData } from './cloud-contract.ts';
import { db, type Entry, type Med } from './db.ts';
import { joined, joinMeds, sameMeds, tidyMeds } from './join-meds.ts';
import { currentOn } from './meds.ts';
import { applyResponse, reminderPlan, setDoseTimes } from './notifications.ts';
import { settings } from './settings.svelte.ts';
import { blank, entries, load, saveMeds, store } from './store.svelte.ts';
import { keyOf } from './sync-db.ts';

const med = (id: string, fields: Partial<Med> = {}): Med => ({ id, name: 'Lithium', dose: '300 mg', perDay: 2, order: 0, ...fields });
const day = (date: string, meds: Entry['meds']): Entry => ({ ...blank(date), meds, updatedAt: 5 });
const row = (taken: number, slots?: string, of = 2) => ({ dose: '300 mg', taken, of, ...(slots && { slots }) });

beforeEach(async () => {
	await db.delete();
	await db.open();
	await load();
	settings.notifications.doses = {};
});

test('only the same medication with the same plan is suggested', () => {
	expect(sameMeds([med('b', { name: 'lithium ', dose: '300mg' }), med('a')]).map((pair) => pair.map(({ id }) => id))).toEqual([['a', 'b']]);
	expect(sameMeds([med('a'), med('b', { dose: '' })])).toHaveLength(1);
	for (const other of [{ dose: '600 mg' }, { perDay: 1 }, { name: 'Lamotrigine' }, { until: '2026-12-01' }]) expect(sameMeds([med('a'), med('b', other)])).toEqual([]);
});

test('the joined medication is current on every day that either was', () => {
	const pairs = [
		[med('a', { from: '2026-12-05' }), med('b', { from: '2026-12-03' })],
		[med('a', { from: '2026-12-05' }), med('b')],
		[med('a', { pauses: [{ from: '2026-12-04', until: '2026-12-10' }] }), med('b', { from: '2026-12-02', pauses: [{ from: '2026-12-07', until: '2026-12-12' }] })],
		[med('a', { from: '2026-12-05', pauses: [{ from: '2026-12-08', until: '2026-12-09' }] }), med('b', { pauses: [{ from: '2026-12-02', until: '2026-12-14' }] })]
	];
	const days = Array.from({ length: 15 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
	for (const [a, b] of pairs) for (const one of [joined(a, b), joined(b, a)]) {
		expect(days.filter((date) => currentOn(one, date))).toEqual(days.filter((date) => currentOn(a, date) || currentOn(b, date)));
		expect(validCloudData('meds', one.id, one)).toBe(true);
	}
});

test('joining moves the doses of past days, counts one that both have once, and syncs', async () => {
	await saveMeds([med('x', { name: 'Other' }), med('a', { dose: '' }), med('b')]);
	await db.entries.bulkPut([
		day('2026-12-01', { b: row(1, 't-') }),
		day('2026-12-02', { a: row(1, 't-'), b: row(1, '-t') }),
		day('2026-12-03', { a: row(1), b: row(1), x: row(2) }),
		day('2026-12-04', { b: row(3, undefined, 3), a: row(0) }),
		day('2026-12-05', { a: row(0, 's-'), b: row(0) })
	]);
	await load();
	await db.cloud.put({ id: 'account', accountId: 'me', email: 'me@example.test', enabled: false, cursor: 0 });
	expect(await joinMeds('a', 'b')).toBe(true);
	expect(store.meds).toMatchObject([{ id: 'x', order: 0 }, { id: 'a', dose: '300 mg', order: 1, joined: ['b'] }]);
	const on = (n: number) => entries.get(`2026-12-0${n}`)?.meds;
	expect(on(1)).toEqual({ a: row(1, 't-') });
	expect(on(2)).toEqual({ a: row(2, 'tt') });
	expect(on(3)).toEqual({ a: row(1), x: row(2) });
	expect(on(4)).toEqual({ a: row(3, undefined, 3) });
	expect(on(5)).toEqual({ a: row(0, 's-') });
	expect((await db.outbox.get(keyOf('me', 'meds', 'b')))?.data).toBeNull();
	expect(await db.outbox.count()).toBe(7); // two medications and five days
	await expect(joinMeds('a', 'b')).rejects.toThrow();
});

test('a dose logged on a device that did not know yet still counts', async () => {
	await saveMeds([med('a', { joined: ['b'] })]);
	await db.entries.put(day('2026-12-01', { b: row(2, 'tt') }));
	await load();
	await tidyMeds();
	expect(entries.get('2026-12-01')?.meds).toEqual({ a: row(2, 'tt') });
	// While both are still in the list, each keeps its own doses.
	await db.entries.put(day('2026-12-02', { b: row(2, 'tt') }));
	await saveMeds([med('a', { joined: ['b'] }), med('b')]);
	await load();
	await tidyMeds();
	expect(entries.get('2026-12-02')?.meds).toEqual({ b: row(2, 'tt') });
});

test('merging an older backup does not bring the second one back', async () => {
	await saveMeds([med('a'), med('b')]);
	await db.entries.put(day('2026-12-01', { b: row(2, 'tt') }));
	await load();
	const file = await makeBackup({ theme: 'dark', beans: 'sky', weekStart: 1, conditions: [], scales: [] });
	await joinMeds('a', 'b');
	await db.entries.clear();
	await restore(await readBackup(file), 'merge');
	expect(store.meds.map(({ id }) => id)).toEqual(['a']);
	expect(entries.get('2026-12-01')?.meds).toEqual({ a: row(2, 'tt') });
});

test('reminders of this device go on after another one joined the two', async () => {
	Object.assign(settings.notifications, { meds: true, doses: { b: ['08:00', '19:30'] } });
	const kept = med('a', { joined: ['b'] });
	await saveMeds([kept]);
	expect(reminderPlan().rules.map(({ med, time }) => [med, time])).toEqual([['a', '08:00'], ['a', '19:30']]);
	await applyResponse({ key: 'k', date: store.today, med: 'b', slot: 0, decision: 'taken', count: 2 }); // an alert from before
	expect(entries.get(store.today)?.meds?.a).toMatchObject({ taken: 1, slots: 't-' });
	setDoseTimes(kept);
	expect(reminderPlan().rules).toEqual([]);
});
