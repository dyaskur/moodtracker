import 'fake-indexeddb/auto';
import { beforeAll, expect, test, vi } from 'vitest';
import { fromKey, toKey } from './dates.ts';
import { db } from './db.ts';
import { seedBlocks } from './seed.ts';
import { deleteEntry, entries, load, saveBlocks, saveEntry, store } from './store.svelte.ts';

const day = '2026-12-22';
beforeAll(load);

test('an early morning in Jakarta belongs to that day', () => {
	const early = new Date(2026, 11, 22, 6, 30);
	expect(early.toISOString().slice(0, 10)).toBe('2026-12-21'); // why toISOString() is banned
	expect(toKey(early)).toBe(day);
	expect(toKey(fromKey(day))).toBe(day);
});

test('fast taps all survive, and undoing everything removes the day', async () => {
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
	await saveEntry(day, (e) => { delete e.sleep; e.steps = 0; });
	expect((await db.entries.get(day))?.steps).toBe(0);
});

test('deleting a day removes its photos and no others', async () => {
	await db.photos.bulkAdd([{ id: 'mine', jpeg: new ArrayBuffer() }, { id: 'other', jpeg: new ArrayBuffer() }]);
	await saveEntry(day, (e) => { e.photos = ['mine']; });
	await saveEntry('2026-12-21', (e) => { e.photos = ['mine']; });
	await deleteEntry(day);
	expect(entries.has(day)).toBe(false);
	expect(await db.photos.toCollection().primaryKeys()).toEqual(['mine', 'other']);
	await deleteEntry('2026-12-21');
	expect(await db.photos.toCollection().primaryKeys()).toEqual(['other']);
});

test('block order is saved', async () => {
	const [first, second, ...rest] = store.blocks;
	await saveBlocks([second, first, ...rest]);
	await load();
	expect(store.blocks.slice(0, 2).map((b) => b.id)).toEqual([second.id, first.id]);
	expect(store.blocks.length).toBe(seedBlocks.length);
});

test('a change made in another window is read before this one can overwrite it', async () => {
	await saveEntry(day, (e) => { e.icons = ['here']; });
	await db.entries.update(day, { icons: ['here', 'there'] });
	const other = new BroadcastChannel('moodtracker');
	other.postMessage('saved');
	await vi.waitFor(() => expect(entries.get(day)?.icons).toEqual(['here', 'there']));
	other.close();
});

test('a day that could not be saved keeps the banner up until it is saved', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(db.entries, 'put').mockRejectedValueOnce(new Error('full')).mockRejectedValueOnce(new Error('full'));
	expect(await saveEntry(day, (e) => { e.mood = 4; })).toBe(false);
	await saveBlocks(store.blocks); // this works, but the day still doesn't fit
	expect(store.saveFailed).toBe(true);
	await saveBlocks(store.blocks);
	expect(store.saveFailed).toBe(false);
	expect((await db.entries.get(day))?.mood).toBe(4);
});

test('an older failed load cannot block edits after a newer load succeeds', async () => {
	let reject!: (reason: Error) => void;
	const read = vi.spyOn(db.entries, 'toArray').mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }) as ReturnType<typeof db.entries.toArray>);
	const older = load().catch(() => {});
	await load();
	reject(new Error('superseded read failed'));
	await older;
	read.mockRestore();
	expect(await saveEntry(day, (e) => { e.note = 'Still editable'; })).toBe(true);
	expect((await db.entries.get(day))?.note).toBe('Still editable');
});

test('a load that overlaps a failed save retains the draft until recovery saves it', async () => {
	const { changeEverything } = await import('./store.svelte.ts');
	let reject!: (reason: Error) => void;
	const read = vi.spyOn(db.entries, 'toArray').mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }) as ReturnType<typeof db.entries.toArray>);
	const loading = load().catch(() => {});
	const put = vi.spyOn(db.entries, 'put').mockRejectedValue(new Error('full'));
	expect(await saveEntry(day, (e) => { e.note = 'Only copy of my draft'; })).toBe(false);
	reject(new Error('read failed'));
	await loading;
	read.mockRestore();
	await expect(changeEverything(async () => {}, false)).rejects.toThrow('earlier change');
	expect(entries.get(day)?.note).toBe('Only copy of my draft');
	expect(store.saveFailed).toBe(true);
	put.mockRestore();
	await changeEverything(async () => {}, false);
	expect(store.saveFailed).toBe(false);
	expect(store.reloadRequired).toBe(false);
	expect((await db.entries.get(day))?.note).toBe('Only copy of my draft');
});
