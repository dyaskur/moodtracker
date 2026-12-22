import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { fromKey, toKey } from './dates.ts';
import { db } from './db.ts';
import { seedBlocks } from './seed.ts';
import { deleteEntry, entries, load, saveBlocks, saveEntry, store } from './store.svelte.ts';

const day = '2026-12-22';

test('an early morning in Jakarta belongs to that day', () => {
	const early = new Date(2026, 11, 22, 6, 30);
	expect(early.toISOString().slice(0, 10)).toBe('2026-12-21'); // why toISOString() is banned
	expect(toKey(early)).toBe(day);
	expect(toKey(fromKey(day))).toBe(day);
});

test('fast taps all survive, and undoing everything removes the day', async () => {
	await load();
	await Promise.all(['a', 'b', 'c'].map((id) => saveEntry(day, (e) => { e.icons.push(id); })));
	expect(entries.get(day)?.icons).toEqual(['a', 'b', 'c']);
	expect((await db.entries.get(day))?.icons).toEqual(['a', 'b', 'c']);
	await saveEntry(day, (e) => { e.icons = []; });
	expect(entries.has(day)).toBe(false);
	expect(await db.entries.get(day)).toBeUndefined();
});

test('"none" and "did not sleep" are kept, because they differ from "not logged"', async () => {
	await saveEntry(day, (e) => { e.scales.elevated = 0; });
	expect((await db.entries.get(day))?.scales).toEqual({ elevated: 0 });
	await saveEntry(day, (e) => { e.scales = {}; e.sleep = []; });
	expect((await db.entries.get(day))?.sleep).toEqual([]);
});

test('deleting a day removes its photos and no others', async () => {
	await db.photos.bulkAdd([{ id: 'mine', blob: new Blob() }, { id: 'other', blob: new Blob() }]);
	await saveEntry(day, (e) => { e.photos = ['mine']; });
	await deleteEntry(day);
	expect(entries.has(day)).toBe(false);
	expect(await db.photos.toCollection().primaryKeys()).toEqual(['other']);
});

test('block order is saved', async () => {
	const [first, second, ...rest] = store.blocks;
	await saveBlocks([second, first, ...rest]);
	await load();
	expect(store.blocks.slice(0, 2).map((b) => b.id)).toEqual([second.id, first.id]);
	expect(store.blocks.length).toBe(seedBlocks.length);
});
