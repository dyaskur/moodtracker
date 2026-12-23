# 02 Data and storage

After this task the app keeps days, blocks and medications in IndexedDB, and any screen can read and change them. Nothing is visible yet.

## How a day is stored

The date is the key, so there is one entry per day. A missing value means "not logged", which differs from an answer of zero.

| Field | Example | Missing | Zero or empty |
| --- | --- | --- | --- |
| `mood` | `4` (5 great to 1 awful) | not logged | never |
| `scales` | `{ elevated: 0, depressed: 2 }` | that scale isn't logged | `0` is "none" |
| `sleep` | `[{ start: '23:30', end: '07:00' }]` | not logged | `[]` is "didn't sleep" |
| `meds` | `{ m1: { dose: '300 mg', taken: 2, of: 3 } }` | not logged | `taken: 0` is a missed dose |
| `icons` | `['symptoms.low-energy']` | never | nothing picked |

Each day keeps its own copy of the medication dose. A new dose then changes tomorrow and leaves last month's chart alone.

Screens read days from memory. `saveEntry` changes memory first and the database right after, so a tap shows at once and fast taps add up. Reading the whole table again after every tap took about 600 ms with ten years of days, which is why the store doesn't use Dexie's `liveQuery`.

## Files

`src/lib/db.ts`

```ts
import { Dexie, type EntityTable } from 'dexie';
import { seedBlocks } from './seed.ts';

export type Mood = 1 | 2 | 3 | 4 | 5;
export const MOODS: Record<Mood, string> = { 5: 'great', 4: 'good', 3: 'okay', 2: 'bad', 1: 'awful' };
export type Level = 0 | 1 | 2 | 3; // none, mild, moderate, severe
export type Scale = 'elevated' | 'depressed' | 'irritable' | 'anxious';

export interface Entry {
	date: string; // 'YYYY-MM-DD' in the phone's own timezone; one entry per day
	mood?: Mood;
	scales: Partial<Record<Scale, Level>>; // strongest level that day; missing = not logged
	sleep?: { start: string; end: string }[]; // 'HH:MM'; [] = didn't sleep; missing = not logged
	meds?: Record<string, { dose: string; taken: number; of: number }>; // by med id; of = 0 for as needed
	icons: string[]; // icon ids
	note: string;
	photos: string[]; // photo ids
	updatedAt: number;
}

export interface Icon {
	id: string;
	label: string;
	image: string; // file name in static/icons, without .svg
	hidden?: boolean;
}

export interface Block {
	id: string;
	name: string;
	kind: 'scales' | 'sleep' | 'meds' | 'icons' | 'note' | 'photos';
	order: number;
	hidden?: boolean;
	collapsed?: boolean;
	icons: Icon[]; // empty unless kind is 'icons'
}

export interface Med {
	id: string;
	name: string;
	dose: string; // free text, such as '300 mg'
	perDay: number; // 1 to 4; 0 = as needed
	from?: string; // first day; missing = since before the app
	until?: string; // first day without it
	pauses?: { from: string; until: string }[]; // times it was stopped and started again
	order: number;
}

/** For new medications and photos. crypto.randomUUID() doesn't exist when a phone opens the app over plain http on the same Wi-Fi. */
export const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export const db = new Dexie('moodtracker') as Dexie & {
	entries: EntityTable<Entry, 'date'>;
	blocks: EntityTable<Block, 'id'>;
	meds: EntityTable<Med, 'id'>;
	photos: EntityTable<{ id: string; jpeg: ArrayBuffer }, 'id'>; // not a Blob: Safari can't store one in a private window
};

db.version(1).stores({ entries: 'date', blocks: 'id, order', meds: 'id, order', photos: 'id' });
db.on('populate', (tx) => tx.table('blocks').bulkAdd(seedBlocks));
```

`src/lib/dates.ts`

```ts
const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key: string) => {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d);
};
```

`src/lib/seed.ts`

```ts
import type { Block } from './db.ts';

// 'label:image' pairs. image is a file in static/icons.
const ICONS: [name: string, hidden: boolean, icons: string][] = [
	['Symptoms', false, 'racing thoughts:cyclone, little sleep:owl, very talkative:speaking-head, big spending:money-with-wings, risky choices:game-die, high energy:high-voltage, big ideas:rocket, hallucinations:eyes, paranoid:detective, low energy:low-battery, no interest:wilted-flower, hopeless:cloud, guilt:pensive-face, crying:loudly-crying-face, isolated:door, brain fog:brain, appetite change:fork-and-knife, overslept:alarm-clock, body aches:adhesive-bandage, flashback:film-frames, nightmare:ghost, on edge:police-car-light, startled:collision, avoidance:stop-sign, numb:ice, spaced out:ringed-planet, panic attack:tornado, worrying:thought-balloon, racing heart:beating-heart, restless:footprints, tense:knot, short breath:lungs, upset stomach:nauseated-face, headache:face-with-head-bandage'],
	['Emotions', false, 'excited:party-popper, relaxed:couch-and-lamp, proud:trophy, hopeful:balloon, happy:sunflower, enthusiastic:fire, in love:two-hearts, refreshed:lemon, calm:lotus, grateful:folded-hands, depressed:cloud-with-rain, lonely:fallen-leaf, anxious:hourglass-not-done, sad:droplet, angry:volcano, pressured:rock, annoyed:mosquito, tired:zzz, stressed:yarn, bored:sloth'],
	['Self-care', false, 'shower:shower, brush teeth:toothbrush, wash face:soap, drink water:glass-of-milk'],
	['Health', false, 'therapy:speech-balloon, doctor visit:stethoscope, sick:face-with-thermometer, period:drop-of-blood'],
	['People', false, 'friends:people-hugging, family:house-with-garden, partner:red-heart, alone:bust-in-silhouette'],
	['Hobbies', false, 'exercise:running-shoe, TV:television, movie:popcorn, gaming:video-game, reading:open-book, walk:hiking-boot, music:headphone, drawing:artist-palette'],
	['Weather', false, 'sunny:sun, cloudy:sun-behind-cloud, rainy:umbrella-with-rain-drops, snowy:snowman, windy:wind-face, stormy:cloud-with-lightning-and-rain, hot:thermometer, cold:snowflake'],
	['Other', true, 'coffee:hot-beverage, tea:teacup-without-handle, beverage:bubble-tea, snack:cookie, alcohol:beer-mug, smoking:cigarette'],
	['Meals', true, 'breakfast:cooking, lunch:bento-box, dinner:curry-rice, night snack:french-fries'],
	['Work', true, 'work:briefcase, end on time:six-oclock, overtime:night-with-stars, vacation:beach-with-umbrella'],
	['School', true, 'class:school, study:books, homework:memo, exam:hundred-points'],
	['Chores', true, 'cleaning:broom, cooking:shallow-pan-of-food, laundry:basket, dishes:sponge'],
	['Events', true, 'stay home:house, restaurant:fork-and-knife-with-plate, cafe:hot-beverage, shopping:shopping-bags, travel:luggage, party:confetti-ball, cinema:clapper-board'],
	['Relationship', true, 'date:rose, anniversary:ring, gift:wrapped-gift, conflict:broken-heart, sex:kiss-mark'],
	['Beauty', true, 'hair:scissors, nails:nail-polish, skincare:lotion-bottle, makeup:lipstick']
];

const slug = (s: string) => s.toLowerCase().replaceAll(' ', '-');
const special = (kind: Block['kind'], name: string) => ({ id: kind, name, kind, icons: [] });

const blocks: Omit<Block, 'order'>[] = [
	special('scales', 'Highs & lows'),
	special('sleep', 'Sleep'),
	special('meds', 'Medications'),
	...ICONS.map(([name, hidden, icons]) => ({
		id: slug(name),
		name,
		kind: 'icons' as const,
		hidden,
		icons: icons.split(', ').map((pair) => {
			const [label, image] = pair.split(':');
			return { id: `${slug(name)}.${slug(label)}`, label, image };
		})
	})),
	special('note', "Today's note"),
	special('photos', "Today's photos")
];

export const seedBlocks: Block[] = blocks.map((block, order) => ({ ...block, order }));

/** Extra pictures offered by the icon picker, next to every image used above. */
export const EXTRA_IMAGES =
	'dog-face cat-face hamster rabbit-face bird fish turtle paw-prints butterfly potted-plant herb cactus deciduous-tree tulip cherry-blossom four-leaf-clover seedling mushroom red-apple banana grapes strawberry avocado carrot broccoli green-salad bread croissant cheese-wedge pizza hamburger spaghetti sushi steaming-bowl rice-ball ice-cream chocolate-bar birthday-cake candy honey-pot wine-glass cocktail-glass soccer-ball basketball tennis badminton bicycle person-swimming boxing-glove skateboard chess-pawn guitar musical-keyboard microphone saxophone violin camera laptop mobile-phone envelope books newspaper pencil paintbrush sewing-needle thread hammer wrench gear key toolbox bucket bathtub bed candle light-bulb teddy-bear pill syringe test-tube dna tooth ear eye flexed-biceps automobile bus train airplane sailboat motorcycle globe-showing-asia-australia mosque church hospital bank department-store camping mountain desert-island sunrise full-moon star rainbow water-wave snow-capped-mountain money-bag credit-card chart-increasing bullseye calendar pushpin check-mark-button red-exclamation-mark red-question-mark growing-heart sparkles crown gem-stone sparkler jack-o-lantern christmas-tree prayer-beads'.split(' ');
```

The Symptoms block comes from what bipolar, depression, PTSD and anxiety trackers ask about. The other blocks follow DailyBean's list. Blocks marked `true` start hidden.

`src/lib/store.svelte.ts`

```ts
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
```

`src/lib/settings.svelte.ts`

```ts
import type { Scale } from './db.ts';

const defaults = {
	theme: 'system' as 'system' | 'light' | 'dark',
	weekStart: 0 as 0 | 1, // 0 Sunday, 1 Monday
	conditions: [] as string[],
	scales: ['elevated', 'depressed', 'irritable', 'anxious'] as Scale[], // rows shown in Highs & lows
	welcomed: false
};

export const settings: typeof defaults = $state({ ...defaults, ...JSON.parse(localStorage.getItem('settings') ?? '{}') });

$effect.root(() => {
	$effect(() => localStorage.setItem('settings', JSON.stringify(settings)));
});
```

`scripts/icons.mjs`

```js
// Copies the pictures the app uses into static/icons. Run once after changing seed.ts: node scripts/icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import data from '@iconify-json/fluent-emoji-flat/icons.json' with { type: 'json' };
import { EXTRA_IMAGES, seedBlocks } from '../src/lib/seed.ts';

const names = [...new Set([...seedBlocks.flatMap((b) => b.icons.map((i) => i.image)), 'pill', ...EXTRA_IMAGES])];
const missing = names.filter((name) => !data.icons[name]);
if (missing.length) throw new Error(`Not in fluent-emoji-flat: ${missing.join(', ')}`);

mkdirSync('static/icons', { recursive: true });
for (const name of names)
	writeFileSync(`static/icons/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${data.icons[name].body}</svg>`);
console.log(`${names.length} icons`);
```

Run it once with `node scripts/icons.mjs`. It writes 241 pictures to `static/icons`.

`src/lib/store.test.ts`

```ts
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
});

test('deleting a day removes its photos and no others', async () => {
	await db.photos.bulkAdd([{ id: 'mine', jpeg: new ArrayBuffer() }, { id: 'other', jpeg: new ArrayBuffer() }]);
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
```

## Done when

- [x] `npx vitest --run` passes.
- [x] `static/icons` holds 241 files, and `npm run build` still succeeds.
- [x] `npm run check` shows 0 errors and 0 warnings.
