import { Dexie, type EntityTable } from 'dexie';
import { seedBlocks } from './seed.ts';
import type { Text } from './text.ts';
import type { Before, CloudAccount, CloudRecord, Pending, Preferences } from './sync-db.ts';

export type Mood = 1 | 2 | 3 | 4 | 5;
export const MOODS: Record<Mood, Text> = { 5: 'great', 4: 'good', 3: 'okay', 2: 'bad', 1: 'awful' };
export type Level = 0 | 1 | 2 | 3; // none, mild, moderate, severe
export type Scale = 'elevated' | 'depressed' | 'irritable' | 'anxious'; // the rows of Highs & lows that come with the app

export type Period = { start: string; end: string }; // 'HH:MM'
export type Sleep = Period | { minutes: number }; // only how long, for someone who doesn't enter the times

export interface Entry {
	date: string; // 'YYYY-MM-DD' in the phone's own timezone; one entry per day
	mood?: Mood;
	scales: Partial<Record<string, Level>>; // by Scale or row id, the strongest level that day; missing = not logged
	mixed?: true; // elevated and depressed at the same time, and not one after the other
	sleep?: Sleep[]; // [] = didn't sleep; missing = not logged
	dailyGoals?: string[]; // completed goal ids
	meds?: Record<string, { dose: string; taken: number; of: number; slots?: string }>; // by med id; of = 0 for as needed
	exercise?: { name: string; minutes: number }[]; // never empty
	steps?: number; // 0 is a value; missing = not logged
	icons: string[]; // icon ids
	title?: string; // of the note; never empty
	note: string;
	tags?: string[]; // without the #; never empty
	photos: string[]; // photo ids
	updatedAt: number;
}

export interface Icon {
	id: string;
	label: string;
	image: string; // file name in static/icons, without .svg
	hidden?: boolean;
}

/** A row the person added to Highs & lows, or one that comes with the app under the name they gave it. */
export interface Row {
	id: string;
	name: string;
	colour?: (typeof COLOURS)[number]; // only on an added row, and so is 'hidden': settings.scales has the others
	hidden?: boolean;
}
export const COLOURS = ['teal', 'pink', 'olive', 'brown'] as const; // of added rows, in app.css

export interface Block {
	id: string;
	name: string;
	kind: 'dailyGoals' | 'goals' | 'scales' | 'sleep' | 'exercise' | 'steps' | 'meds' | 'icons' | 'note' | 'photos';
	order: number;
	hidden?: boolean;
	always?: boolean; // whether a day shows it without asking; missing = as isMain() in store.svelte.ts says
	collapsed?: boolean;
	icons: Icon[]; // empty unless kind is 'icons'
	tasks?: DailyGoal[]; // only on Daily Goals
	rows?: Row[]; // only when kind is 'scales'
}

export interface Med {
	id: string;
	name: string;
	dose: string; // free text, such as '300 mg'
	perDay: number; // 1 to 4; 0 = as needed
	from?: string; // first day; missing = since before the app
	until?: string; // first day without it
	pauses?: { from: string; until: string }[]; // times it was stopped and started again
	joined?: string[]; // ids of the same medication from other devices, which this one replaced
	order: number;
}

export interface DailyGoal {
	id: string;
	name: string;
	emoji: string;
	from: string;
	until?: string; // first day without this version
	once?: true; // for one day only; an ended daily goal has `until` as well
	reminder?: string; // local HH:MM
}

export interface Goal {
	id: string; // of the icon to log, so an icon has one goal
	times: number;
	period: 'week' | 'month';
	order: number;
}

export const PLAN_FIELDS = ['warning', 'grounding', 'contacts', 'care', 'safer'] as const;
export type PlanField = (typeof PLAN_FIELDS)[number];
export interface PlanStep { id: PlanField; value: string }

/** For new medications and photos. crypto.randomUUID() doesn't exist when a phone opens the app over plain http on the same Wi-Fi. */
export const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export const db = new Dexie('moodtracker') as Dexie & {
	entries: EntityTable<Entry, 'date'>;
	blocks: EntityTable<Block, 'id'>;
	meds: EntityTable<Med, 'id'>;
	goals: EntityTable<Goal, 'id'>;
	plan: EntityTable<PlanStep, 'id'>;
	meta: EntityTable<{ id: string; value: string }, 'id'>; // device-only restore generation, never exported
	photos: EntityTable<{ id: string; jpeg: ArrayBuffer }, 'id'>; // not a Blob: Safari can't store one in a private window
	cloud: EntityTable<CloudAccount, 'id'>;
	cloudRecords: EntityTable<CloudRecord, 'key'>;
	outbox: EntityTable<Pending, 'key'>;
	cloudPhotos: EntityTable<{ key: string; jpeg: ArrayBuffer }, 'key'>;
	preferences: EntityTable<{ id: 'preferences'; data: Preferences }, 'id'>;
	before: EntityTable<Before, 'id'>; // the journal as it was before it was combined with one in the cloud
};

db.version(1).stores({ entries: 'date', blocks: 'id, order', meds: 'id, order', photos: 'id' });
db.version(2).stores({ goals: 'id, order' });
db.version(3).stores({ plan: 'id' });
db.version(4).stores({ meta: 'id' });
db.version(5).stores({ cloud: 'id', cloudRecords: 'key', outbox: 'key', cloudPhotos: 'key', preferences: 'id' });
db.version(6).stores({ before: 'id' });
db.on('populate', (tx) => tx.table('blocks').bulkAdd(seedBlocks));
