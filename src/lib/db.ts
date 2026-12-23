import { Dexie, type EntityTable } from 'dexie';
import { seedBlocks } from './seed.ts';
import type { Text } from './text.ts';

export type Mood = 1 | 2 | 3 | 4 | 5;
export const MOODS: Record<Mood, Text> = { 5: 'great', 4: 'good', 3: 'okay', 2: 'bad', 1: 'awful' };
export type Level = 0 | 1 | 2 | 3; // none, mild, moderate, severe
export type Scale = 'elevated' | 'depressed' | 'irritable' | 'anxious';

export interface Entry {
	date: string; // 'YYYY-MM-DD' in the phone's own timezone; one entry per day
	mood?: Mood;
	scales: Partial<Record<Scale, Level>>; // strongest level that day; missing = not logged
	sleep?: { start: string; end: string }[]; // 'HH:MM'; [] = didn't sleep; missing = not logged
	meds?: Record<string, { dose: string; taken: number; of: number }>; // by med id; of = 0 for as needed
	exercise?: { name: string; minutes: number }[]; // never empty
	steps?: number; // 0 is a value; missing = not logged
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
	kind: 'goals' | 'scales' | 'sleep' | 'exercise' | 'steps' | 'meds' | 'icons' | 'note' | 'photos';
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

export interface Goal {
	id: string; // of the icon to log, so an icon has one goal
	times: number;
	period: 'week' | 'month';
	order: number;
}

/** For new medications and photos. crypto.randomUUID() doesn't exist when a phone opens the app over plain http on the same Wi-Fi. */
export const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export const db = new Dexie('moodtracker') as Dexie & {
	entries: EntityTable<Entry, 'date'>;
	blocks: EntityTable<Block, 'id'>;
	meds: EntityTable<Med, 'id'>;
	goals: EntityTable<Goal, 'id'>;
	photos: EntityTable<{ id: string; jpeg: ArrayBuffer }, 'id'>; // not a Blob: Safari can't store one in a private window
};

db.version(1).stores({ entries: 'date', blocks: 'id, order', meds: 'id, order', photos: 'id' });
db.version(2).stores({ goals: 'id, order' });
db.on('populate', (tx) => tx.table('blocks').bulkAdd(seedBlocks));
