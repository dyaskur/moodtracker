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

test('a successful stale read keeps newer edits and deletions, while adopting unrelated days', async () => {
	await saveEntry(day, (e) => { e.note = 'Before read'; });
	const removed = '2026-12-20';
	const other = '2026-12-19';
	await saveEntry(removed, (e) => { e.note = 'Delete while reading'; });
	const rows = await db.entries.toArray();
	rows.push({ date: other, note: 'From another window', icons: [], photos: [], scales: {}, updatedAt: 1 });
	let release!: () => void;
	const read = vi.spyOn(db.entries, 'toArray').mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(rows); }) as ReturnType<typeof db.entries.toArray>);
	const loading = load();
	await saveEntry(day, (e) => { e.note = 'Newer local edit'; });
	await deleteEntry(removed);
	release();
	await loading;
	read.mockRestore();
	expect(entries.get(day)?.note).toBe('Newer local edit');
	expect(entries.has(removed)).toBe(false);
	expect(entries.get(other)?.note).toBe('From another window');
	await saveEntry(day, (e) => { e.mood = 3; });
	expect((await db.entries.get(day))?.note).toBe('Newer local edit');
});

test('successful reads overlapping a failed save do not erase the unsaved draft', async () => {
	const { changeEverything } = await import('./store.svelte.ts');
	const rows = await db.entries.toArray();
	let release!: () => void;
	const read = vi.spyOn(db.entries, 'toArray').mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(rows); }) as ReturnType<typeof db.entries.toArray>);
	const loading = load();
	const put = vi.spyOn(db.entries, 'put').mockRejectedValue(new Error('full'));
	expect(await saveEntry(day, (e) => { e.note = 'Unsaved during successful read'; })).toBe(false);
	release();
	await loading;
	read.mockRestore();
	expect(entries.get(day)?.note).toBe('Unsaved during successful read');
	expect(store.reloadRequired).toBe(true);
	put.mockRestore();
	await changeEverything(async () => {}, false);
	expect((await db.entries.get(day))?.note).toBe('Unsaved during successful read');
});

test('queued photos survive overlapping selections and a superseding refresh before the next edit', async () => {
	const { addPhoto } = await import('./photos.ts');
	const date = '2026-12-18';
	let release!: () => void;
	const original = db.entries.toArray.bind(db.entries);
	const read = vi.spyOn(db.entries, 'toArray').mockImplementationOnce(() => original().then((rows) => new Promise((resolve) => { release = () => resolve(rows); })) as ReturnType<typeof db.entries.toArray>);
	const first = addPhoto(date, new ArrayBuffer(3), performance.now());
	await vi.waitFor(() => expect(release).toBeTypeOf('function'));
	const second = addPhoto(date, new ArrayBuffer(4), performance.now());
	// A newer refresh must be adopted before the photo operation permits editing again.
	let finish!: () => void;
	read.mockImplementationOnce(() => original().then((rows) => new Promise((resolve) => { finish = () => resolve(rows); })) as ReturnType<typeof db.entries.toArray>);
	const newer = load();
	await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
	release();
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(store.restoring).toBe(true);
	finish();
	await newer;
	expect(await first).toBeUndefined();
	expect(await second).toBeUndefined();
	read.mockRestore();
	expect(entries.get(date)?.photos).toHaveLength(2);
	await saveEntry(date, (e) => { e.note = 'Both pictures stay'; });
	expect((await db.entries.get(date))?.photos).toHaveLength(2);
});

test('a completed restore cancels photos picked before it with a useful message', async () => {
	const { changeEverything } = await import('./store.svelte.ts');
	const { addPhoto } = await import('./photos.ts');
	const picked = performance.now();
	await changeEverything(async () => {});
	expect(await addPhoto('2026-12-17', new ArrayBuffer(3), picked)).toContain('journal');
	expect(await db.entries.get('2026-12-17')).toBeUndefined();
});

test('deleting a photo keeps the bytes needed to choose a cloud conflict offline', async () => {
	const { chooseVersion, keyOf } = await import('./sync-db.ts');
	const source = '2026-12-16';
	const target = '2026-12-15';
	const photo = 'conflict-only-photo';
	await db.photos.put({ id: photo, jpeg: new ArrayBuffer(7) });
	await saveEntry(source, (e) => { e.photos = [photo]; });
	await saveEntry(target, (e) => { e.note = 'Local choice'; });
	const key = keyOf('offline-account', 'entries', target);
	const conflict = { key, kind: 'entries' as const, id: target, revision: 2, data: { ...entries.get(target)!, note: 'Cloud choice', photos: [photo] } };
	const pending = { key, kind: 'entries' as const, id: target, revision: 1, data: entries.get(target)!, operationId: 'offline-conflict', conflict };
	await db.outbox.put(pending);
	await deleteEntry(source);
	expect((await db.photos.get(photo))?.jpeg.byteLength).toBe(7);
	await chooseVersion(pending, false);
	await load();
	await saveEntry(target, (e) => { e.note += ' and edited offline'; });
	expect((await db.entries.get(target))?.photos).toEqual([photo]);
	expect((await db.photos.get(photo))?.jpeg.byteLength).toBe(7);
});
