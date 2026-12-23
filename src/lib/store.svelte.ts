import { SvelteMap } from 'svelte/reactivity';
import { toKey } from './dates.ts';
import { db, type Block, type Entry, type Med } from './db.ts';

/** Every logged day, by date. Screens read this; only the functions below change it. */
export const entries = new SvelteMap<string, Entry>();

let blocks = $state.raw<Block[]>([]);
const icons = $derived(new Map(blocks.flatMap((block) => block.icons).map((icon) => [icon.id, icon]))); // hidden ones too: past days use them
let meds = $state.raw<Med[]>([]);
let today = $state(toKey(new Date()));
const failed = new SvelteMap<string, () => Promise<unknown>>(); // writes that never reached the disk, by what they save

export const store = {
	get blocks() { return blocks; },
	get icons() { return icons; },
	get meds() { return meds; },
	get today() { return today; },
	get saveFailed() { return failed.size > 0; }
};

/** Call once, from the root layout, and wait for it before showing any page. */
export async function load() {
	const [e, b, m] = await Promise.all([
		db.entries.toArray(),
		db.blocks.orderBy('order').toArray(),
		db.meds.orderBy('order').toArray()
	]);
	entries.clear();
	for (const entry of e) entries.set(entry.date, entry);
	blocks = b;
	meds = m;
}

/** Call when the app comes back to the front, and every minute: a phone left open overnight must move to the new day. */
export const refreshToday = () => { today = toKey(new Date()); };

// Two windows on one device: when another window saves, read everything again, or the next tap here would save an old copy
// of the day over it. Changes that couldn't be saved exist only in this window's memory, so then it stays as it is.
const otherWindows = new BroadcastChannel('moodtracker');
otherWindows.onmessage = () => { if (!failed.size) load(); };

async function attempt(what: string, save: () => Promise<unknown>) {
	try {
		await save();
		failed.delete(what);
		otherWindows.postMessage('saved');
		return true;
	} catch (error) {
		failed.set(what, save);
		console.error(error);
		return false;
	}
}

/** Runs a database write and returns whether it worked. One that fails raises the 'not saved' banner, and is tried again after the next one that works. */
async function write(what: string, save: () => Promise<unknown>) {
	const saved = await attempt(what, save);
	if (saved) for (const [other, again] of [...failed]) await attempt(other, again);
	return saved;
}

const blank = (date: string): Entry => ({ date, scales: {}, icons: [], note: '', photos: [], updatedAt: 0 });

const isBlank = (e: Entry) =>
	!e.mood && !e.sleep && !e.meds && !e.note.trim() && !e.icons.length && !e.photos.length && !Object.keys(e.scales).length;

/** The only way to change a day. Memory changes at once, so the screen is instant and fast taps add up; the database write follows.
 * A photo that comes or goes with the change is written or deleted in the same transaction. */
export function saveEntry(date: string, change: (entry: Entry) => void, photo?: { id: string; save: () => Promise<unknown> }) {
	const entry = structuredClone(entries.get(date) ?? blank(date));
	change(entry);
	entry.updatedAt = Date.now();
	if (isBlank(entry)) entries.delete(date);
	else entries.set(date, entry);
	const save = () => {
		const latest = entries.get(date); // looked up when it runs, so a second try never writes an old copy
		return latest ? db.entries.put(latest) : db.entries.delete(date);
	};
	if (!photo) return write(date, save);
	return write(photo.id, () => db.transaction('rw', db.entries, db.photos, () => Promise.all([save(), photo.save()])));
}

/** When a day was last deleted. A photo picked before that must not bring the day back. */
export const deletedAt = new Map<string, number>();

/** Removes the whole day, photos included. */
export function deleteEntry(date: string) {
	const photos = entries.get(date)?.photos ?? [];
	entries.delete(date);
	deletedAt.set(date, performance.now());
	return write(date, () => db.transaction('rw', db.entries, db.photos, () =>
		Promise.all([db.entries.delete(date), db.photos.bulkDelete(photos)])
	));
}

/** Saves the whole list, in the order given. */
export function saveBlocks(next: Block[]) {
	blocks = next.map((block, order) => ({ ...block, order }));
	return write('blocks', () => db.transaction('rw', db.blocks, () => db.blocks.clear().then(() => db.blocks.bulkAdd(blocks))));
}

export function saveMeds(next: Med[]) {
	meds = next.map((med, order) => ({ ...med, order }));
	return write('meds', () => db.transaction('rw', db.meds, () => db.meds.clear().then(() => db.meds.bulkAdd(meds))));
}
