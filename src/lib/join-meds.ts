import { db, type Entry, type Med } from './db.ts';
import { doseSlots } from './meds.ts';
import { changeEverything, entries, store } from './store.svelte.ts';
import { trackedRestore } from './sync-db.ts';

type Doses = NonNullable<Entry['meds']>;
const plain = (text: string) => text.replace(/\s/g, '').toLowerCase(); // '300mg' and '300 mg'

/** Medications that look like one that was added on two devices. Another dose or count can be a second plan on purpose, so those are left alone. */
export function sameMeds(meds: Med[]): [Med, Med][] {
	const current = meds.filter(({ until }) => !until);
	return current.flatMap((a, i) => current.slice(i + 1)
		.filter((b) => plain(a.name) === plain(b.name) && a.perDay === b.perDay && (!a.dose.trim() || !b.dose.trim() || plain(a.dose) === plain(b.dose)))
		.map((b): [Med, Med] => (a.id < b.id ? [a, b] : [b, a]))); // the same one stays on every device, also when two of them join at once
}

const DAY_ONE = ''; // before any date
/** When a medication that isn't stopped was not taken. */
const off = ({ from, pauses = [] }: Med) => [...(from ? [{ from: DAY_ONE, until: from }] : []), ...pauses];

/** One medication for two. It was taken whenever either of them was. */
export function joined(keep: Med, drop: Med): Med {
	const both = off(keep).flatMap((a) => off(drop).map((b) => ({ from: a.from > b.from ? a.from : b.from, until: a.until < b.until ? a.until : b.until })))
		.filter(({ from, until }) => from < until);
	const pauses = both.filter(({ from }) => from !== DAY_ONE);
	return {
		...keep, dose: keep.dose.trim() ? keep.dose : drop.dose,
		from: both.find(({ from }) => from === DAY_ONE)?.until,
		pauses: pauses.length ? pauses : undefined,
		joined: [...new Set([...(keep.joined ?? []), drop.id, ...(drop.joined ?? [])])]
	};
}

/** Two rows about the same doses: one that is ticked in either was taken, and counts once. */
function sameDoses(a: Doses[string], b: Doses[string]): Doses[string] {
	const dose = a.dose || b.dose;
	if (a.of !== b.of || !a.of || a.of > 4) return { ...(b.taken > a.taken ? b : a), dose };
	const other = doseSlots(b);
	const slots = [...doseSlots(a)].map((slot, i) => (slot === 't' || other[i] === 't' ? 't' : slot === 's' || other[i] === 's' ? 's' : '-')).join('');
	return { dose, taken: slots.split('t').length - 1, of: a.of, ...((a.slots || b.slots) && { slots }) };
}

/** Which medication now stands for the ones that were joined into it. */
const heirs = (meds: Med[]) => new Map(meds.flatMap(({ id, joined = [] }) => joined.filter((old) => !meds.some((med) => med.id === old)).map((old) => [old, id] as const)));

/** The day with every dose under the medication that is still there. The same object if nothing changes. */
function tidy(day: Entry, to: Map<string, string>): Entry {
	if (!day.meds || !Object.keys(day.meds).some((id) => to.has(id))) return day;
	const meds: Doses = {};
	for (const [id, row] of Object.entries(day.meds)) {
		const heir = to.get(id) ?? id;
		meds[heir] = meds[heir] ? (id === heir ? sameDoses(row, meds[heir]) : sameDoses(meds[heir], row)) : row;
	}
	return { ...day, meds };
}

/** For a list that came together from two places: without the medications that one of them had already joined into another. */
export function tidyList(meds: Med[], days: Entry[]) {
	const gone = new Set(meds.flatMap(({ joined = [] }) => joined));
	const left = meds.filter(({ id }) => !gone.has(id));
	const to = heirs(left);
	return { meds: left, days: days.map((day) => tidy(day, to)) };
}

/** The days that have doses under a medication that was joined into another, as they should be. */
function untidy(days: Entry[], meds: Med[]) {
	const to = heirs(meds);
	return to.size ? days.map((day) => tidy(day, to)).filter((day, i) => day !== days[i]) : [];
}

// No helper that awaits the database: one more level of those and Dexie ends the transaction too early.
/** Makes one medication of two, on every past day as well. Throws if nothing was changed, and returns false if the screen needs a reload. */
export const joinMeds = (keep: string, drop: string) => changeEverything(() => trackedRestore(async () => {
	const meds = await db.meds.orderBy('order').toArray();
	const [a, b] = [keep, drop].map((id) => meds.find((med) => med.id === id));
	if (!a || !b) throw new Error('The medications changed in another window.');
	const left = meds.filter((med) => med !== b).map((med, order) => ({ ...(med === a ? joined(a, b) : med), order }));
	await db.meds.clear();
	await db.meds.bulkPut(left);
	await db.entries.bulkPut(untidy(await db.entries.toArray(), left));
}), false);

/** A dose can still be logged under the old medication, on a device that didn't know yet that the two were joined. */
export async function tidyMeds() {
	if (!untidy([...entries.values()], store.meds).length) return;
	await changeEverything(() => trackedRestore(async () => {
		const meds = await db.meds.toArray();
		await db.entries.bulkPut(untidy(await db.entries.toArray(), meds));
	}), false);
}
