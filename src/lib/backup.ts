import { separate } from './cloud-contract.ts';
import { mergeVersions } from './daily-goals.ts';
import { fromKey, toKey } from './dates.ts';
import { COLOURS, db, newId, PLAN_FIELDS, type PlanStep, type Block, type DailyGoal, type Entry, type Goal, type Med, type Scale } from './db.ts';
import { MOST } from './goals.ts';
import { SCALES } from './levels.ts';
import { MAX_PHOTOS } from './photos.ts';
import { PRESETS } from './presets.ts';
import { changeEverything, entries, store, withNew } from './store.svelte.ts';
import { t } from './text.ts';
import { THEMES, type Theme } from './themes.ts';
import { keyOf, trackedRestore } from './sync-db.ts';
export { validCloudData } from './cloud-contract.ts';

const VERSION = 5; // 5 adds Daily Goals. 4 adds the safety plan; older apps would silently drop it. 3 added note titles/tags; 2 added custom scales and sleep hours.
// The app's first name. It stays, so older backups and older versions keep working.
const START = '{"app":"moodtracker",';

/** The settings that belong to the person. The PIN and what this device was told or asked stay out. */
export interface SavedSettings {
	theme: 'system' | 'light' | 'dark';
	beans: Theme;
	weekStart: 0 | 1;
	conditions: string[];
	scales: Scale[];
}
export interface Backup {
	saved: string; // the day it was made
	settings: SavedSettings;
	entries: Entry[];
	blocks: Block[];
	meds: Med[];
	goals: Goal[];
	plan?: PlanStep[]; // absent in backups before version 4
	photos: Map<string, ArrayBuffer>;
}

const toBase64 = (bytes: Uint8Array) => {
	let text = '';
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); // all at once is too many arguments
	return btoa(text);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

/** Everything in one JSON file. Each photo has a line of its own, so nobody ever needs the whole file as one text: browsers limit how long that can be. */
export async function makeBackup({ theme, beans, weekStart, conditions, scales }: SavedSettings) {
	if (store.saveFailed) throw new Error('Save pending changes before making a backup.');
	const plan = await db.plan.toArray(); // another window may have saved or cleared fields since our last refresh
	if (store.saveFailed) throw new Error('Save pending changes before making a backup.');
	const days = [...entries.values()];
	const saved = toKey(new Date());
	const head = { app: 'moodtracker', version: VERSION, saved, settings: { theme, beans: Object.hasOwn(THEMES, beans) ? beans : 'classic', weekStart, conditions, scales }, entries: days, blocks: store.savedBlocks, meds: store.meds, goals: store.goals, plan };
	if (!valid(head)) throw new Error('Restoring would refuse this backup.'); // better now than when the old phone is gone
	const parts: BlobPart[] = [`${JSON.stringify(head).slice(0, -1)},"photos":[\n`];
	let comma = '';
	for (const id of days.flatMap((day) => day.photos)) {
		const photo = await db.photos.get(id);
		if (!photo) continue;
		parts.push(new Blob([`${comma}${JSON.stringify({ id, jpeg: toBase64(new Uint8Array(photo.jpeg)) })}`])); // a Blob, so the browser can move it out of memory
		comma = ',\n';
	}
	return new File([...parts, '\n]}\n'], `starmood-${saved}.json`, { type: 'application/json' });
}

// What a file must look like. One wrong value could keep a screen from opening, so a file with one is refused as a whole.
type Check = (value: unknown) => boolean;
const text: Check = (v) => typeof v === 'string';
const whole = (from: number, to: number): Check => (v) => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;
const oneOf = (values: readonly unknown[]): Check => (v) => values.includes(v);
const maybe = (check: Check): Check => (v) => v === undefined || check(v);
const list = (check: Check, from = 0, to = Infinity): Check => (v) => Array.isArray(v) && v.length >= from && v.length <= to && v.every(check);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const record = (key: Check, value: Check): Check => (v) => isObject(v) && Object.entries(v).every(([k, x]) => key(k) && value(x));
const shape = (checks: Record<string, Check>): Check => (v) => isObject(v) && Object.entries(checks).every(([key, check]) => check(v[key]));

const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && toKey(fromKey(v)) === v;
const start: Check = (v) => typeof v === 'string' && /^\d{4,6}-\d\d-\d\d$/.test(v); // of a medication: it is typed in, and years such as 0026 were saved before the field refused them
const time: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const image: Check = (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v);
const yesNo = maybe(oneOf([true, false]));
const absent: Check = (v) => v === undefined;
const period = shape({ start: time, end: time, minutes: absent });
const hours = shape({ minutes: whole(1, 1439), start: absent, end: absent });
const photo = shape({ id: text, jpeg: text });

const checks = {
	saved: date,
	plan: maybe((v) => list(shape({ id: oneOf(PLAN_FIELDS), value: text }), 0, PLAN_FIELDS.length)(v) && new Set((v as PlanStep[]).map(({ id }) => id)).size === (v as PlanStep[]).length),
	settings: shape({
		theme: oneOf(['system', 'light', 'dark']),
		beans: oneOf(Object.keys(THEMES)),
		weekStart: whole(0, 1),
		conditions: list(oneOf(Object.keys(PRESETS))),
		scales: list(oneOf(Object.keys(SCALES)))
	}),
	entries: list(shape({
		date,
		mood: maybe(whole(1, 5)),
		scales: record(text, whole(0, 3)),
		mixed: maybe(oneOf([true])),
		sleep: maybe((v) => list(period)(v) || list(hours, 1, 1)(v)), // the day page shows either the times or the hours
		dailyGoals: maybe((v) => list(text)(v) && new Set(v as string[]).size === (v as string[]).length),
		meds: maybe(record(text, shape({ dose: text, taken: whole(0, 1000), of: whole(0, 1000), slots: maybe(v => typeof v === 'string' && /^[ts-]{1,4}$/.test(v)) }))),
		exercise: maybe(list(shape({ name: text, minutes: whole(1, 1440) }), 1)),
		steps: maybe(whole(0, 999_999)),
		icons: list(text),
		title: maybe(text),
		note: text,
		tags: maybe((v) => list(text, 1)(v) && new Set(v as string[]).size === (v as string[]).length), // the day page can't show one twice
		photos: list(text, 0, MAX_PHOTOS),
		updatedAt: whole(0, Number.MAX_SAFE_INTEGER)
	})),
	blocks: list(shape({
		id: text,
		name: text,
		kind: oneOf(['dailyGoals', 'goals', 'scales', 'sleep', 'exercise', 'steps', 'meds', 'icons', 'note', 'photos']),
		hidden: yesNo,
		always: yesNo,
		collapsed: yesNo,
		tasks: maybe((v) => list(shape({ id: text, name: text, emoji: text, from: date, until: maybe(date), once: maybe(oneOf([true])), reminder: maybe(time) }))(v) && separate(v as DailyGoal[])),
		rows: maybe(list(shape({ id: text, name: text, colour: maybe(oneOf(COLOURS)), hidden: yesNo }))),
		icons: list(shape({ id: text, label: text, image, hidden: yesNo }))
	}), 1),
	meds: list(shape({ id: text, name: text, dose: text, perDay: whole(0, 4), from: maybe(start), until: maybe(date), pauses: maybe(list(shape({ from: date, until: date }))) })),
	goals: list((goal) => ['week', 'month'].some((period) => shape({ id: text, times: whole(1, MOST[period as Goal['period']]), period: oneOf([period]) })(goal)))
};
const valid = shape(checks);

async function* linesOf(file: Blob) {
	const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
	let rest = '';
	for (let next = await reader.read(); !next.done; next = await reader.read()) {
		const lines = (rest + next.value).split('\n');
		rest = lines.pop()!;
		yield* lines;
	}
	yield rest;
}

/** Reads and checks a whole file. It changes nothing, and throws an error whose message is for the person. */
export async function readBackup(file: Blob): Promise<Backup> {
	if ((await file.slice(0, START.length).text()) !== START) throw new Error(t("That isn't a StarMood backup. Its name starts with 'starmood' or 'moodtracker' and ends with '.json'."));
	let head: Omit<Backup, 'photos'> & { version: number };
	const photos: Backup['photos'] = new Map();
	let complete = false;
	try {
		const lines = linesOf(file);
		head = JSON.parse(`${(await lines.next()).value}]}`);
		if (!(head.version > VERSION)) {
			for await (const line of lines) {
				if (line === ']}') complete = true;
				else if (line) {
					const saved = JSON.parse(line.replace(/,$/, ''));
					if (!photo(saved)) throw new Error('not a photo');
					photos.set(saved.id, fromBase64(saved.jpeg));
				}
			}
			complete &&= Number.isInteger(head.version) && head.version >= 1 && valid(head) && (head.version < 4 || Array.isArray(head.plan));
		}
	} catch {
		throw new Error(t('This backup is damaged or incomplete. Nothing was changed.'));
	}
	if (head.version > VERSION) throw new Error(t('This backup comes from a newer version of the app. Close the app, open it again, then try once more.'));
	if (!complete) throw new Error(t('This backup is damaged or incomplete. Nothing was changed.'));
	const { theme, beans, weekStart, conditions, scales } = head.settings; // nothing else, or a file could take the PIN off
	return { ...head, settings: { theme, beans, weekStart, conditions, scales }, photos };
}

/** Everything in `mine`, and what only `theirs` has. */
const both = <Item extends { id: string }>(mine: Item[], theirs: Item[]) => [...mine, ...theirs.filter(({ id }) => !mine.some((item) => item.id === id))];

/** Blocks keep the names and order they have here. Icons and added rows that are missing here come along, because the days in the file use them. */
function bothBlocks(mine: Block[], theirs: Block[], days: Entry[]) {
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
function bothMeds(mine: Med[], theirs: Med[]) {
	const stopped = (med: Med, other: Med) => (med.until === other.until || !other.pauses?.some(({ from }) => from === med.until) ? med.until : undefined); // a pause that begins on that day: it was started again
	return both(mine, theirs).map((med) => {
		const other = mine.includes(med) && theirs.find(({ id }) => id === med.id);
		if (!other) return med;
		const pauses = [...(med.pauses ?? []), ...(other.pauses ?? []).filter(({ from }) => !med.pauses?.some((pause) => pause.from === from))];
		return { ...med, until: stopped(med, other) ?? stopped(other, med), pauses: pauses.length ? pauses : undefined };
	});
}

/** Puts a checked backup on this device, in place of everything or next to it. When merging, the version of a day that was changed last wins. */
export const restore = (backup: Backup, how: 'replace' | 'merge', scope?: { accountId?: string }) => changeEverything(() => trackedRestore(async () => {
	let { entries: days, blocks, meds, goals } = backup;
	let steps = backup.plan ?? [];
	const photos = new Map(backup.photos);
	const renamed = new Map<string, string>();
	const missing = new Set<string>();
	const account = await db.cloud.get('account');
	if (scope && scope.accountId !== account?.accountId) throw new Error('cloud_binding_changed');
	for (const [id, jpeg] of backup.photos) {
		const local = await db.photos.get(id);
		const previous = (account && await db.cloudPhotos.get(keyOf(account.accountId, 'entries', id))) || local;
		if (!previous || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || previous.jpeg.byteLength !== jpeg.byteLength || !new Uint8Array(previous.jpeg).every((byte, i) => byte === new Uint8Array(jpeg)[i])) {
			const fresh = newId();
			renamed.set(id, fresh);
			if (!local) missing.add(id);
			photos.delete(id);
			photos.set(fresh, jpeg);
		}
	}
	days = days.map((day) => ({ ...day, photos: day.photos.map((id) => renamed.get(id) ?? id) }));
	if (how === 'merge') {
		steps = both(await db.plan.toArray(), steps); // local fields, including ones intentionally cleared, win
		const newest = new Map((await db.entries.toArray()).map((day) => [day.date, day]));
		for (const day of days) if (day.updatedAt > (newest.get(day.date)?.updatedAt ?? -1)) newest.set(day.date, day);
		days = [...newest.values()];
		blocks = bothBlocks(withNew(await db.blocks.orderBy('order').toArray()), blocks, days);
		meds = bothMeds(await db.meds.orderBy('order').toArray(), meds);
		goals = both(await db.goals.orderBy('order').toArray(), goals);
	}
	// A locally retained day may still reference bytes missing from this device.
	days = days.map((day) => ({ ...day, photos: day.photos.map((id) => missing.has(id) ? renamed.get(id)! : id) }));
	const here = new Set(await db.photos.toCollection().primaryKeys());
	const exists = (id: string) => here.has(id) || photos.has(id);
	days = days.map((day) => (day.photos.every(exists) ? day : { ...day, photos: day.photos.filter(exists) }));
	const used = new Set(days.flatMap((day) => day.photos));

	await db.photos.bulkDelete([...here].filter((id) => !used.has(id)));
	for (const [id, jpeg] of photos) if (used.has(id)) await db.photos.put({ id, jpeg });
	const inOrder = <Item>(items: Item[]) => items.map((item, order) => ({ ...item, order }));
	await Promise.all([db.entries.clear(), db.blocks.clear(), db.meds.clear(), db.goals.clear(), db.plan.clear()]);
	await Promise.all([db.entries.bulkPut(days), db.blocks.bulkPut(inOrder(blocks)), db.meds.bulkPut(inOrder(meds)), db.goals.bulkPut(inOrder(goals)), db.plan.bulkPut(steps)]);
}));
