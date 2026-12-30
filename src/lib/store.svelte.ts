import { SvelteMap } from 'svelte/reactivity';
import { toKey } from './dates.ts';
import { db, newId, type Block, type Entry, type Goal, type Med, type Scale, type PlanField } from './db.ts';
import { ANY_HINTS, SCALES } from './levels.ts';
import { FACELESS, seedBlocks } from './seed.ts';
import { settings } from './settings.svelte.ts';
import { named, t } from './text.ts';
import { deleteUnusedPhotos, trackedWrite } from './sync-db.ts';

/** Every logged day, by date. Screens read this; only the functions below change it. */
export const entries = new SvelteMap<string, Entry>();
export const plan = new SvelteMap<PlanField, string>();

// The blocks and icons that come with the app are saved with their English names and shown in the chosen language. One that the person renamed stays as it was typed.
const OURS = new Map(seedBlocks.flatMap((block) => [[block.id, block.name], ...block.icons.map(({ id, label }): [string, string] => [id, label])] as [string, string][]));
const rename = (list: Block[], change: (name: string, ours: string, id: string) => string) => {
	const to = (id: string, name: string) => change(name, OURS.get(id) ?? '', id);
	return list.map((block) => ({ ...block, name: to(block.id, block.name), icons: block.icons.map((icon) => ({ ...icon, label: to(icon.id, icon.label) })) }));
};

let savedBlocks = $state.raw<Block[]>([]);
const blocks = $derived(rename(savedBlocks, (name, ours) => (name === ours ? named(name) : name)).map((block) => ({ ...block, icons: block.icons.map((icon) => ({ ...icon, image: FACELESS[icon.image] ?? icon.image })) })));
const icons = $derived(new Map(blocks.flatMap((block) => block.icons).map((icon) => [icon.id, icon]))); // hidden ones too: past days use them
const scales = $derived.by(() => {
	const rows = blocks.find(({ kind }) => kind === 'scales')?.rows ?? [];
	const ours = (Object.keys(SCALES) as Scale[]).map((id) => {
		const name = rows.find((row) => row.id === id)?.name;
		return { id: id as string, name: name ?? t(SCALES[id].label), colour: id as string, hints: name ? ANY_HINTS : SCALES[id].hints, hidden: !settings.scales.includes(id) };
	});
	return [...ours, ...rows.flatMap(({ id, name, colour, hidden = false }) => (colour ? { id, name, colour: colour as string, hints: ANY_HINTS, hidden } : []))];
});
let meds = $state.raw<Med[]>([]);
let goals = $state.raw<Goal[]>([]);
const liveGoals = $derived(goals.filter(({ id }) => icons.has(id))); // a deleted icon takes its goal along
let today = $state(toKey(new Date()));
let restoring = $state(0);
let restoringBackup = $state(0);
let reloadRequired = $state(false);
let planConflict = $state(false);
let planEpoch = '';
let planEdits = 0;
let loadGeneration = 0;
let loading = Promise.resolve();
const entryEdits = new Map<string, number>();
const failed = new SvelteMap<string, () => Promise<unknown>>(); // writes that never reached the disk, by what they save

export const store = {
	get blocks() { return blocks; },
	get savedBlocks() { return savedBlocks; }, // with the English names, for a backup
	get icons() { return icons; },
	get scales() { return scales; }, // the rows of Highs & lows, ours and added ones, hidden ones too
	get meds() { return meds; },
	get goals() { return liveGoals; },
	get today() { return today; },
	get restoring() { return restoring > 0; }, // keep stale writes blocked during both sync and backup restoration
	get restoringBackup() { return restoringBackup > 0; }, // only a backup needs the full-screen restore dialog
	get reloadRequired() { return reloadRequired; },
	get saveFailed() { return failed.size > 0; },
	get planConflict() { return planConflict; }
};

/** Whether every day shows this block. The others wait under 'Log more', so a day starts short. */
export function isMain({ always, kind, id }: Block) {
	if (always !== undefined) return always;
	if (kind === 'goals') return liveGoals.length > 0;
	if (kind === 'dailyGoals') return true;
	if (kind === 'meds') return meds.length > 0;
	if (id === 'symptoms') return settings.conditions.length > 0;
	return ['scales', 'sleep', 'emotions', 'note'].includes(id);
}

/** Adds the special blocks that came with a later version, each after its neighbour in seed.ts. They reach the disk with the next change of the blocks. */
export function withNew(saved: Block[]) {
	const list = [...saved];
	for (const [i, block] of seedBlocks.entries())
		if (block.kind !== 'icons' && !list.some(({ id }) => id === block.id)) list.splice(list.findIndex(({ id }) => id === seedBlocks[i - 1]?.id) + 1, 0, block);
	return list;
}

/** Call once, from the root layout, and wait for it before showing any page. */
export function load(): Promise<void> {
	loading = read();
	return loading;
}

async function read(): Promise<void> {
	const generation = ++loadGeneration;
	const edits = planEdits;
	const before = new Map(entryEdits);
	const [e, b, m, g, [p, epoch]] = await Promise.all([
		db.entries.toArray(),
		db.blocks.orderBy('order').toArray(),
		db.meds.orderBy('order').toArray(),
		db.goals.orderBy('order').toArray(),
		db.transaction('r', db.plan, db.meta, () => Promise.all([db.plan.toArray(), db.meta.get('restore')]))
	]).catch((error) => { if (generation === loadGeneration) reloadRequired = true; throw error; });
	if (generation !== loadGeneration) return loading;
	if (failed.size) { reloadRequired = true; return; } // an edit may have failed while these reads were in flight
	const changed = [...entryEdits].filter(([date, edit]) => edit !== before.get(date)).map(([date]) => [date, entries.get(date)] as const);
	entries.clear();
	for (const entry of e) entries.set(entry.date, entry);
	for (const [date, entry] of changed) {
		if (entry) entries.set(date, entry);
		else entries.delete(date);
	}
	savedBlocks = withNew(b);
	meds = m;
	goals = g;
	if (edits === planEdits && ![...failed.keys()].some((id) => id.startsWith('plan-'))) {
		plan.clear();
		for (const { id, value } of p) plan.set(id, value);
		planEpoch = epoch?.value ?? '';
	}
	reloadRequired = false;
}

/** Each field saves separately, so editing contacts cannot overwrite a grounding step in another window. */
export function savePlan(id: PlanField, value: string) {
	if (restoring || reloadRequired || planConflict) return Promise.resolve(false);
	const epoch = planEpoch;
	planEdits++;
	plan.set(id, value);
	return write(`plan-${id}`, () => trackedWrite('plan', id, async () => {
		if ((await db.meta.get('restore'))?.value !== (epoch || undefined)) {
			planConflict = true;
			throw new Error('Another window restored the plan. Keep unsaved text until the window is reloaded.');
		}
		await db.plan.put({ id, value: plan.get(id) ?? '' });
	}));
}

/** Call when the app comes back to the front, and every minute: a phone left open overnight must move to the new day. */
export const refreshToday = () => { today = toKey(new Date()); };

// Two windows on one device: when another window saves, read everything again, or the next tap here would save an old copy
// of the day over it. Changes that couldn't be saved exist only in this window's memory, so then it stays as it is.
const otherWindows = new BroadcastChannel('moodtracker');
otherWindows.onmessage = async ({ data }) => {
	if (failed.size) return;
	if (data !== 'restoring' && data !== 'refreshing') return load();
	restoring++;
	if (data === 'restoring') restoringBackup++;
	await load().finally(() => {
		restoring--;
		if (data === 'restoring') restoringBackup--;
	}); // the database lets it read only after the restore, also when that fails or its window is closed
};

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

/** Throws only if the restore did not commit. Returns false if the committed data needs a screen reload. */
export async function changeEverything(change: () => Promise<void>, resetPlan = true) {
	restoring++;
	if (resetPlan) restoringBackup++;
	try {
		for (const [what, save] of [...failed]) if (!(await attempt(what, save))) throw new Error('An earlier change is not on the disk yet, and reading the disk again would lose it.');
		await db.transaction('rw', db.tables, () => {
			otherWindows.postMessage(resetPlan ? 'restoring' : 'refreshing'); // from in here, so that what they read next waits for this transaction
			return (resetPlan ? db.meta.bulkPut([
				{ id: 'restore', value: newId() },
				{ id: 'photos-reset', value: String(performance.timeOrigin + performance.now()) }
			]) : Promise.resolve()).then(change);
		});
		try {
			await load();
			return !reloadRequired;
		} catch (error) {
			console.error(error);
			return false; // the transaction committed; callers must apply settings and reload, not claim a rollback
		}
	} finally {
		restoring--;
		if (resetPlan) restoringBackup--;
	}
}

export const blank = (date: string): Entry => ({ date, scales: {}, icons: [], note: '', photos: [], updatedAt: 0 });

const isBlank = (e: Entry) =>
	!e.dailyGoals?.length && !e.mood && !e.sleep && !e.meds && !e.exercise && e.steps === undefined && !e.title?.trim() && !e.note.trim() && !e.tags && !e.icons.length && !e.photos.length && !Object.keys(e.scales).length;

/** The only way to change a day. Memory changes at once, so the screen is instant and fast taps add up; the database write follows.
 * A photo that comes or goes with the change is written or deleted in the same transaction. */
export function saveEntry(date: string, change: (entry: Entry) => void, photo?: { id: string; save: () => Promise<unknown> }) {
	if (restoring || reloadRequired) return Promise.resolve(false); // a photo that was still being made smaller would save an old copy over the restored day
	entryEdits.set(date, (entryEdits.get(date) ?? 0) + 1);
	const entry = structuredClone(entries.get(date) ?? blank(date));
	change(entry);
	entry.updatedAt = Date.now();
	if (isBlank(entry)) entries.delete(date);
	else entries.set(date, entry);
	const save = () => {
		const latest = entries.get(date); // looked up when it runs, so a second try never writes an old copy
		return latest ? db.entries.put(latest) : db.entries.delete(date);
	};
	return write(photo?.id ?? date, () => trackedWrite('entries', date, async () => {
		await save();
		await photo?.save();
	}));
}

export const toggleIcon = (date: string, id: string) => saveEntry(date, (e) => {
	e.icons = e.icons.includes(id) ? e.icons.filter((i) => i !== id) : [...e.icons, id];
});

/** When a day was last deleted. A photo picked before that must not bring the day back. */
export const deletedAt = new Map<string, number>();

/** Removes the whole day, photos included. */
export function deleteEntry(date: string) {
	if (restoring || reloadRequired) return Promise.resolve(false);
	entryEdits.set(date, (entryEdits.get(date) ?? 0) + 1);
	const photos = entries.get(date)?.photos ?? [];
	entries.delete(date);
	deletedAt.set(date, performance.now());
	return write(date, () => trackedWrite('entries', date, async () => {
		await db.entries.delete(date);
		await db.meta.put({ id: `deleted-${date}`, value: String(performance.timeOrigin + performance.now()) });
		await deleteUnusedPhotos(photos);
	}));
}

/** Saves the whole list, in the order given. */
export function saveBlocks(next: Block[]) {
	if (restoring || reloadRequired) return Promise.resolve(false);
	const before = new Map(savedBlocks.flatMap((block) => [[block.id, block.name], ...block.icons.map(({ id, label }) => [id, label])] as [string, string][]));
	// A name that is saved as it is shown was typed by the person, also when it happens to be our translation.
	savedBlocks = rename(next, (name, ours, id) => (ours && name === named(ours) && name !== before.get(id) ? ours : name)).map((block, order) => ({ ...block, order }));
	return write('blocks', () => trackedWrite('blocks', undefined, () => db.blocks.clear().then(() => db.blocks.bulkAdd(savedBlocks))));
}

export function saveMeds(next: Med[]) {
	if (restoring || reloadRequired) return Promise.resolve(false);
	meds = next.map((med, order) => ({ ...med, order }));
	return write('meds', () => trackedWrite('meds', undefined, () => db.meds.clear().then(() => db.meds.bulkAdd(meds))));
}

export function saveGoals(next: Goal[]) {
	if (restoring || reloadRequired) return Promise.resolve(false);
	goals = next.map((goal, order) => ({ ...goal, order }));
	return write('goals', () => trackedWrite('goals', undefined, () => db.goals.clear().then(() => db.goals.bulkAdd(goals))));
}
