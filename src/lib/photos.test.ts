import 'fake-indexeddb/auto';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from './db.ts';
import { addPhoto, removePhoto } from './photos.ts';
import { deleteEntry, entries, saveEntry, store } from './store.svelte.ts';

const day = '2026-12-22';
const jpeg = new ArrayBuffer(8);
const now = () => performance.now();
const kept = async () => ({ day: (await db.entries.get(day))?.photos, bytes: await db.photos.toCollection().primaryKeys() });

beforeEach(async () => {
	await deleteEntry(day);
	await db.photos.clear();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

test('a day never holds more than three photos, however they were picked', async () => {
	const messages = await Promise.all([1, 2, 3, 4].map(() => addPhoto(day, jpeg, now())));
	expect(entries.get(day)?.photos).toHaveLength(3);
	expect(messages.filter(Boolean)).toEqual(['A day holds up to three photos.']);
	expect((await kept()).bytes).toHaveLength(3);
});

test('a photo picked before the day was deleted does not bring it back', async () => {
	await saveEntry(day, (e) => { e.note = 'Private'; });
	const picked = now();
	await deleteEntry(day);
	await addPhoto(day, jpeg, picked); // making it smaller takes a moment
	expect(entries.has(day)).toBe(false);
	expect(await kept()).toEqual({ day: undefined, bytes: [] });
	await addPhoto(day, jpeg, now()); // picked after the deletion
	expect(entries.get(day)?.photos).toHaveLength(1);
});

test('a photo and its place on the day are saved together or not at all', async () => {
	await saveEntry(day, (e) => { e.note = 'Slow start'; });
	vi.spyOn(db.entries, 'put').mockRejectedValueOnce(new Error('full'));
	expect(await addPhoto(day, jpeg, now())).toMatch("couldn't be saved");
	expect(entries.get(day)).toMatchObject({ note: 'Slow start', photos: [] });
	expect(await kept()).toEqual({ day: [], bytes: [] });
	expect(store.saveFailed).toBe(false);
});

test('a photo and its place on the day are removed together or not at all', async () => {
	await addPhoto(day, jpeg, now());
	const [id] = entries.get(day)!.photos;
	await saveEntry(day, (e) => { e.note = 'Slow start'; });
	vi.spyOn(db.photos, 'delete').mockRejectedValueOnce(new Error('broken'));
	await removePhoto(day, id);
	expect(await kept()).toEqual({ day: [id], bytes: [id] }); // as it was, and the banner is up
	expect(store.saveFailed).toBe(true);
	await saveEntry(day, (e) => { e.mood = 4; }); // the next save that works also finishes the removal
	expect(await kept()).toEqual({ day: [], bytes: [] });
	expect(store.saveFailed).toBe(false);
});
