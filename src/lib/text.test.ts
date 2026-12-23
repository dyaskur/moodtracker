import 'fake-indexeddb/auto';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { makeBackup, readBackup } from './backup.ts';
import { clock, dayCount, longDate, weekdays } from './dates.ts';
import { db } from './db.ts';
import { ACTIVITIES, stepCount } from './exercise.ts';
import { PRESETS } from './presets.ts';
import { seedBlocks } from './seed.ts';
import { settings } from './settings.svelte.ts';
import { duration } from './stats.ts';
import { load, saveBlocks, store } from './store.svelte.ts';
import { ID } from './text.id.ts';

beforeAll(load);
afterEach(() => { settings.language = 'en'; });

test('every built-in name has a translation, and no translation loses a value', () => {
	const names = [...seedBlocks.flatMap((b) => [b.name, ...b.icons.map(({ label }) => label)]), ...Object.keys(ACTIVITIES), ...Object.keys(PRESETS)];
	expect(names.filter((name) => !Object.hasOwn(ID, name))).toEqual([]);
	const values = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort();
	expect(Object.entries(ID).filter(([en, id]) => `${values(en)}` !== `${values(id)}`)).toEqual([]);
});

test('dates, times and numbers follow the language', () => {
	settings.language = 'id';
	expect([longDate('2026-12-22'), clock('23:30'), stepCount(4833), dayCount(1), duration(450)]).toEqual(['Selasa, 22 Desember', '23.30', '4.833 langkah', '1 hari', '7j 30m']);
	expect(weekdays(1)).toEqual(['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']);
	settings.language = 'en';
	expect([longDate('2026-12-22'), clock('23:30'), stepCount(4833), dayCount(1), duration(450)]).toEqual(['Tuesday, December 22', '11:30 PM', '4,833 steps', '1 day', '7h 30m']);
	expect(weekdays(0)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
});

test('built-in names are shown in the chosen language and saved in English, and a name of your own stays', async () => {
	settings.language = 'id';
	const icon = (id: string) => store.icons.get(id)?.label;
	expect([store.blocks.find(({ id }) => id === 'weather')?.name, icon('hobbies.walk')]).toEqual(['Cuaca', 'jalan kaki']);
	await saveBlocks(store.blocks.map((b) => ({ ...b, icons: b.icons.map((i) => (i.id === 'hobbies.music' ? { ...i, label: 'gitar' } : i)) })));

	const names = (await db.blocks.toArray()).flatMap((b) => [b.name, ...b.icons.map(({ label }) => label)]);
	expect(names).toEqual(expect.arrayContaining(['Weather', 'walk', 'gitar']));
	expect(names).not.toContain('jalan kaki');
	const { blocks } = await readBackup(await makeBackup({ theme: 'system', beans: 'classic', weekStart: 0, conditions: [], scales: ['anxious'] }));
	expect(blocks.map(({ name }) => name)).toContain('Weather');

	settings.language = 'en';
	expect([icon('hobbies.walk'), icon('hobbies.music')]).toEqual(['walk', 'gitar']);
});

test('a name of your own that is also our translation stays when something else is saved', async () => {
	const name = () => store.blocks.find(({ id }) => id === 'hobbies')?.name;
	const rename = (to: string) => saveBlocks(store.blocks.map((b) => (b.id === 'hobbies' ? { ...b, name: to } : b)));
	await rename('Hobi');
	settings.language = 'id';
	await saveBlocks(store.blocks.map((b) => (b.id === 'weather' ? { ...b, collapsed: true } : b)));
	settings.language = 'en';
	expect(name()).toBe('Hobi');

	settings.language = 'id';
	await rename('Hobiku');
	await rename('Hobi'); // typed back to ours, so it follows the language again
	settings.language = 'en';
	expect(name()).toBe('Hobbies');
});
