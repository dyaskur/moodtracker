import { SvelteMap } from 'svelte/reactivity';
import { toKey } from './dates.ts';
import { db, type Block, type Entry, type Med } from './db.ts';

/** Every logged day, by date. Screens read this; only the functions below change it. */
export const entries = new SvelteMap<string, Entry>();

let blocks = $state.raw<Block[]>([]);
let meds = $state.raw<Med[]>([]);
let today = $state(toKey(new Date()));
let saveFailed = $state(false);

export const store = {
	get blocks() { return blocks; },
	get meds() { return meds; },
	get today() { return today; },
	get saveFailed() { return saveFailed; }
};

/** Call once, from the root layout, and wait for it before showing any page. */
export async function load() {
	const [e, b, m] = await Promise.all([
		db.entries.toArray(),
		db.blocks.orderBy('order').toArray(),
		db.meds.orderBy('order').toArray()
	]);
	for (const entry of e) entries.set(entry.date, entry);
	blocks = b;
	meds = m;
}

/** Call when the app comes back to the front, and every minute: a phone left open overnight must move to the new day. */
export const refreshToday = () => { today = toKey(new Date()); };

// Two windows on one device: when another window saves, reload this one the next time it gets focus.
const otherWindows = new BroadcastChannel('moodtracker');
otherWindows.onmessage = () => addEventListener('focus', () => location.reload(), { once: true });

/** Runs a database write. If it fails, raises the 'not saved' banner and returns false. */
export async function write(work: Promise<unknown>) {
	try {
		await work;
		saveFailed = false;
		otherWindows.postMessage('saved');
		return true;
	} catch (error) {
		saveFailed = true;
		console.error(error);
		return false;
	}
}

const blank = (date: string): Entry => ({ date, scales: {}, icons: [], note: '', photos: [], updatedAt: 0 });

const isBlank = (e: Entry) =>
	!e.mood && !e.sleep && !e.meds && !e.note.trim() && !e.icons.length && !e.photos.length && !Object.keys(e.scales).length;

/** The only way to change a day. Memory changes at once, so the screen is instant and fast taps add up; the database write follows. */
export function saveEntry(date: string, change: (entry: Entry) => void) {
	const entry = structuredClone(entries.get(date) ?? blank(date));
	change(entry);
	entry.updatedAt = Date.now();
	if (isBlank(entry)) {
		entries.delete(date);
		return write(db.entries.delete(date));
	}
	entries.set(date, entry);
	return write(db.entries.put(entry));
}

/** Removes the whole day, photos included. */
export function deleteEntry(date: string) {
	const photos = entries.get(date)?.photos ?? [];
	entries.delete(date);
	return write(db.transaction('rw', db.entries, db.photos, () =>
		Promise.all([db.entries.delete(date), db.photos.bulkDelete(photos)])
	));
}

/** Saves the whole list, in the order given. */
export function saveBlocks(next: Block[]) {
	blocks = next.map((block, order) => ({ ...block, order }));
	return write(db.transaction('rw', db.blocks, () => db.blocks.clear().then(() => db.blocks.bulkAdd(blocks))));
}

export function saveMeds(next: Med[]) {
	meds = next.map((med, order) => ({ ...med, order }));
	return write(db.transaction('rw', db.meds, () => db.meds.clear().then(() => db.meds.bulkAdd(meds))));
}
