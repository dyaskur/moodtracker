import { expect, test } from 'vitest';
import type { Block, Entry } from './db.ts';
import { bothDays, combine, combinable } from './merge.ts';
import { seedBlocks } from './seed.ts';

const day = (fields: Partial<Entry>): Entry => ({ date: '2026-12-22', scales: {}, icons: [], note: '', photos: [], updatedAt: 1, ...fields });

test('a day keeps what both devices logged, and the last change decides a single value', () => {
	const phone = day({ mood: 2, note: 'Morning', icons: ['a', 'b'], tags: ['x'], photos: ['1'], scales: { anxious: 1, irritable: 2 }, steps: 0, updatedAt: 1 });
	const tablet = day({ mood: 4, note: 'Evening', icons: ['b', 'c'], photos: ['2'], scales: { anxious: 3 }, sleep: [], updatedAt: 2 });
	for (const joined of [bothDays(phone, tablet), bothDays(tablet, phone)]) {
		expect(joined).toMatchObject({ mood: 4, note: 'Morning\n\nEvening', icons: ['a', 'b', 'c'], tags: ['x'], scales: { anxious: 3, irritable: 2 }, steps: 0, sleep: [], updatedAt: 2 });
		expect(joined?.photos.toSorted()).toEqual(['1', '2']);
	}
});

test('a text that is already in the other is not repeated, and no title is lost', () => {
	const joined = bothDays(day({ title: 'Walk', note: 'By the river' }), day({ title: 'Rest', note: 'At home', updatedAt: 2 }))!;
	expect(joined).toMatchObject({ title: 'Rest', note: 'Walk\nBy the river\n\nAt home' });
	expect(bothDays(joined, day({ title: 'Walk', note: 'By the river' }))?.note).toBe(joined.note);
	expect(bothDays(day({ note: 'Same' }), day({ note: 'Same, and more', updatedAt: 2 }))?.note).toBe('Same, and more');
	expect(bothDays(day({ note: 'Only here' }), day({ updatedAt: 2 }))?.note).toBe('Only here');
});

test('mixed follows the version that has both poles', () => {
	const mixed = day({ scales: { elevated: 1, depressed: 1 }, mixed: true });
	expect(bothDays(mixed, day({ updatedAt: 2 }))?.mixed).toBe(true);
	expect(bothDays(mixed, day({ scales: { elevated: 0 }, updatedAt: 2 }))).not.toHaveProperty('mixed');
	expect(bothDays(mixed, day({ scales: { elevated: 1, depressed: 2 }, updatedAt: 2 }))).not.toHaveProperty('mixed');
});

test('too many photos for one day are left to the person', () => {
	const [mine, theirs] = [day({ photos: ['1', '2'] }), day({ photos: ['3', '4'] })];
	expect(bothDays(mine, theirs)).toBeUndefined();
	expect(combinable('entries', mine, theirs)).toBe(false);
	expect(bothDays(mine, theirs, ['4', '1'])?.photos).toEqual(['4', '1']);
	expect(bothDays(mine, theirs, ['1', '2', '3', '4'])).toBeUndefined();
	expect(bothDays(mine, day({ photos: ['2', '3'] }))?.photos).toHaveLength(3);
});

test('blocks follow the cloud, and bring only the icons that are needed', () => {
	const seed = seedBlocks.find(({ id }) => id === 'hobbies')!;
	const [first, second, third] = seed.icons;
	const theirs: Block = { ...seed, name: 'Fun', order: 1, icons: seed.icons.slice(3) }; // three deleted, of which one moved
	const other: Block = { ...seedBlocks.find(({ id }) => id === 'weather')!, icons: [third] };
	const cloud = [{ key: 'w', kind: 'blocks' as const, id: 'weather', revision: 1, data: other }];
	expect(combine('blocks', 'hobbies', seed, theirs, [], cloud)).toEqual(theirs); // a new device adds nothing
	const days = [day({ icons: [first.id, third.id] })];
	const own = { id: 'own', label: 'pottery', image: 'herb' };
	const joined = combine('blocks', 'hobbies', { ...seed, icons: [...seed.icons, own] }, theirs, days, cloud) as Block;
	expect(joined).toMatchObject({ name: 'Fun', order: 1 });
	expect(joined.icons).toEqual([...theirs.icons, first, own]);
	expect(joined.icons).not.toContain(second);
});

test('a deleted record gives way, and the safety plan keeps both texts', () => {
	expect(combine('entries', '2026-12-22', null, day({ note: 'x' }), [], [])).toMatchObject({ note: 'x' });
	expect(combine('entries', '2026-12-22', day({ note: 'x' }), null, [], [])).toMatchObject({ note: 'x' });
	expect(combine('plan', 'care', { id: 'care', value: 'Tea' }, { id: 'care', value: 'Walk' }, [], [])).toEqual({ id: 'care', value: 'Walk\n\nTea' });
});

test('a text or title inside another word is not a repeat', () => {
	expect(bothDays(day({ note: 'happy' }), day({ note: 'unhappy', updatedAt: 2 }))?.note).toBe('happy\n\nunhappy');
	expect(bothDays(day({ note: 'happy' }), day({ note: 'unhappy, then happy', updatedAt: 2 }))?.note).toBe('unhappy, then happy');
	expect(combine('plan', 'contacts', { id: 'contacts', value: 'Ann' }, { id: 'contacts', value: 'Anna' }, [], [])).toEqual({ id: 'contacts', value: 'Anna\n\nAnn' });
	expect(bothDays(day({ title: 'Rest', note: 'Morning' }), day({ title: 'Walk', note: 'Restless night', updatedAt: 2 }))).toMatchObject({ title: 'Walk', note: 'Rest\nMorning\n\nRestless night' });
});

test('a block deleted in the cloud only comes back with the icons that are needed', () => {
	const seed = seedBlocks.find(({ id }) => id === 'hobbies')!;
	const [first, second] = seed.icons;
	const own = { id: 'own', label: 'pottery', image: 'herb' };
	const cloud = [{ key: 'w', kind: 'blocks' as const, id: 'weather', revision: 1, data: { ...seed, id: 'weather', icons: [second] } }];
	expect(combine('blocks', 'hobbies', seed, null, [], cloud)).toBeNull();
	expect(combine('blocks', 'hobbies', { ...seed, icons: [...seed.icons, own] }, null, [day({ icons: [first.id, second.id] })], cloud)).toEqual({ ...seed, icons: [first, own] });
});

test('a daily goal that was checked only in the cloud is still shown on that day', () => {
	const goals = seedBlocks.find(({ kind }) => kind === 'dailyGoals')!;
	const walk = (until: string) => ({ ...goals, tasks: [{ id: 'walk', name: 'Walk', emoji: '🚶', from: '2026-12-01', until }] });
	const checked = day({ date: '2026-12-07', dailyGoals: ['walk'] });
	const joined = combine('blocks', goals.id, walk('2026-12-05'), walk('2026-12-10'), [day({ date: '2026-12-07' })], [{ key: 'd', kind: 'entries', id: checked.date, revision: 1, data: checked }]) as Block;
	expect(joined.tasks?.some(({ from, until }) => from <= checked.date && (!until || checked.date < until))).toBe(true);
});
