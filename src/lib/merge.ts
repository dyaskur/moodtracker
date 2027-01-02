import { mergeVersions } from './daily-goals.ts';
import { type Block, type Entry, type Med, type PlanStep } from './db.ts';
import { MAX_PHOTOS } from './photos.ts';
import { seedBlocks } from './seed.ts';
import type { CloudRecord, Data, Kind } from './sync-db.ts';

/** Everything in `mine`, and what only `theirs` has. */
export const both = <Item extends { id: string }>(mine: Item[], theirs: Item[]) => [...mine, ...theirs.filter(({ id }) => !mine.some((item) => item.id === id))];

/** Blocks keep the names and order they have here. Icons and added rows that are missing here come along, because the days in the file use them. */
export function bothBlocks(mine: Block[], theirs: Block[], days: Entry[]) {
	const known = new Set(mine.flatMap((block) => block.icons.map(({ id }) => id)));
	const fresh = theirs.map((block) => ({ ...block, icons: block.icons.filter(({ id }) => !known.has(id)), rows: block.rows?.filter(({ colour }) => colour) }));
	return both(mine, fresh).map((block) => {
		const other = mine.includes(block) && fresh.find(({ id }) => id === block.id);
		if (!other) return block;
		if (other.tasks) block = { ...block, tasks: mergeVersions(block.tasks ?? [], other.tasks, days) };
		return { ...block, icons: [...block.icons, ...other.icons], ...(other.rows?.length && { rows: both(block.rows ?? [], other.rows) }) };
	});
}

/** Medications keep the name and dose they have here. Stopping or starting one again on the other device counts here too. */
export function bothMeds(mine: Med[], theirs: Med[]) {
	const stopped = (med: Med, other: Med) => (med.until === other.until || !other.pauses?.some(({ from }) => from === med.until) ? med.until : undefined); // a pause that begins on that day: it was started again
	return both(mine, theirs).map((med) => {
		const other = mine.includes(med) && theirs.find(({ id }) => id === med.id);
		if (!other) return med;
		const pauses = [...(med.pauses ?? []), ...(other.pauses ?? []).filter(({ from }) => !med.pauses?.some((pause) => pause.from === from))];
		const joined = union(med.joined, other.joined);
		return { ...med, until: stopped(med, other) ?? stopped(other, med), pauses: pauses.length ? pauses : undefined, ...(joined.length && { joined }) };
	});
}

const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];
/** Whether a text has the other as whole words: 'unhappy' doesn't have 'happy'. */
function has(text: string, part: string) {
	for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) {
		const end = at + part.length;
		const inWord = (/^[\p{L}\p{M}\p{N}]/u.test(part) && /[\p{L}\p{M}\p{N}]$/u.test(text.slice(Math.max(0, at - 2), at)))
			|| (/[\p{L}\p{M}\p{N}]$/u.test(part) && /^[\p{L}\p{M}\p{N}]/u.test(text.slice(end, end + 2)));
		if (!inWord) return true;
	}
	return false;
}
/** Both texts, once if one already has the other. */
const bothTexts = (first: string, second: string) => {
	const [a, b] = [first.trim(), second.trim()];
	return has(a, b) ? first : has(b, a) ? second : `${a}\n\n${b}`;
};

/** One day from two devices. Whatever can stand next to each other stays; of a mood or another single value, the day that was changed last counts.
 * Nothing if the photos of both don't fit on one day: then the person has to choose which ones to `keep`. */
export function bothDays(mine: Entry, theirs: Entry, keep?: string[]): Entry | undefined {
	const photos = union(theirs.photos, mine.photos).filter((id) => !keep || keep.includes(id));
	if (photos.length > MAX_PHOTOS) return;
	const [older, newer] = mine.updatedAt > theirs.updatedAt ? [theirs, mine] : [mine, theirs];
	const day: Entry = {
		date: mine.date,
		scales: { ...older.scales, ...newer.scales },
		icons: union(older.icons, newer.icons),
		note: '',
		photos,
		updatedAt: newer.updatedAt
	};
	const mood = newer.mood ?? older.mood;
	if (mood) day.mood = mood;
	const sleep = newer.sleep ?? older.sleep; // not both: a day has either the times or the hours
	if (sleep) day.sleep = sleep;
	const steps = newer.steps ?? older.steps;
	if (steps !== undefined) day.steps = steps;
	const poles = [newer, older].find(({ scales }) => scales.elevated !== undefined && scales.depressed !== undefined);
	if (poles?.mixed && day.scales.elevated && day.scales.depressed) day.mixed = true;
	if (older.meds || newer.meds) day.meds = { ...older.meds, ...newer.meds };
	const exercise = [...(older.exercise ?? []).filter(({ name }) => !newer.exercise?.some((other) => other.name === name)), ...(newer.exercise ?? [])];
	if (exercise.length) day.exercise = exercise;
	const dailyGoals = union(older.dailyGoals, newer.dailyGoals);
	if (dailyGoals.length) day.dailyGoals = dailyGoals;
	const tags = union(older.tags, newer.tags);
	if (tags.length) day.tags = tags;

	// A day has one title. The other one moves to the top of the note it belonged to.
	const [before, title] = [older.title?.trim(), newer.title?.trim()];
	if (title || before) day.title = title || before;
	const moved = newer.note.split('\n').some((line) => line.trim() === before); // by an earlier merge
	day.note = bothTexts(before && title && before !== title && !moved ? `${before}\n${older.note}`.trim() : older.note, newer.note);
	return day;
}

const OURS = new Set(seedBlocks.flatMap((block) => block.icons.map(({ id }) => id)));

/** Joins one record of this device with its version in the cloud. A deleted one gives way to the other, except a block that only has what came with the app. Undefined if only the person can choose.
 * `days` are those of this device and `cloud` has every record of the account. Not async: it runs inside a transaction, which would end while it waits. */
export function combine(kind: Kind, id: string, mine: Data, theirs: Data, days: Entry[], cloud: CloudRecord[], keep?: string[]): Data | undefined {
	if (kind === 'blocks' && mine) {
		const local = mine as Block;
		const used = new Set(days.flatMap((day) => day.icons));
		// All of them, because an icon may be in another block there.
		const others = cloud.filter((record) => record.kind === 'blocks' && record.data && record.id !== id).map(({ data }) => data as Block);
		// An icon that came with the app was deleted there on purpose, so it only comes back for a day that has it.
		const icons = local.icons.filter((icon) => !OURS.has(icon.id) || used.has(icon.id));
		if (!theirs) {
			if (local.kind !== 'icons') return mine;
			const left = icons.filter((icon) => !others.some((block) => block.icons.some((other) => other.id === icon.id)));
			return left.length ? { ...local, icons: left } : null; // the block stays deleted when nothing needs it
		}
		// The days of the account too, or a daily goal that was checked there could end before that day.
		const theirDays = cloud.filter((record) => record.kind === 'entries' && record.data).map(({ data }) => data as Entry);
		return bothBlocks([theirs as Block, ...others], [{ ...local, icons }], [...days, ...theirDays])[0];
	}
	if (!mine || !theirs) return mine ?? theirs;
	if (kind === 'entries') return bothDays(mine as Entry, theirs as Entry, keep);
	if (kind === 'meds') return bothMeds([theirs as Med], [mine as Med])[0];
	if (kind === 'plan') return { ...(theirs as PlanStep), value: bothTexts((theirs as PlanStep).value, (mine as PlanStep).value) };
	return theirs; // the settings and goals of the account
}

/** Whether combining gives something else than choosing one of the two. */
export const combinable = (kind: Kind, mine: Data, theirs: Data) =>
	!!mine && !!theirs && kind !== 'settings' && kind !== 'goals' && (kind !== 'entries' || !!bothDays(mine as Entry, theirs as Entry));
