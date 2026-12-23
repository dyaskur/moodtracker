import 'fake-indexeddb/auto';
import { beforeAll, expect, test } from 'vitest';
import { db, type Goal } from './db.ts';
import { progress } from './goals.ts';
import { load, saveBlocks, saveEntry, saveGoals, store } from './store.svelte.ts';

const goal = (period: Goal['period']): Goal => ({ id: 'hobbies.walk', times: 3, period, order: 0 });

beforeAll(async () => {
	await load();
	// Sunday the 29th to Tuesday the 1st, across the end of a month, and Saturday the 5th
	for (const day of ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-05']) await saveEntry(day, (e) => { e.icons = ['hobbies.walk', 'hobbies.music']; });
	await saveEntry('2026-12-02', (e) => { e.icons = ['hobbies.music']; });
});

test('a week follows the chosen first day and crosses months, a month does not', () => {
	expect(progress(goal('week'), '2026-12-02', 0)).toBe(4);
	expect(progress(goal('week'), '2026-12-02', 1)).toBe(3); // Sunday the 29th belongs to the week before
	expect(progress(goal('week'), '2026-11-29', 1)).toBe(1);
	expect(progress(goal('month'), '2026-12-31', 0)).toBe(2);
	expect(progress(goal('month'), '2026-11-01', 0)).toBe(2);
});

test('goals are saved, and one whose icon was deleted is gone', async () => {
	await saveGoals([goal('week'), { ...goal('month'), id: 'hobbies.music' }]);
	await saveBlocks(store.blocks.map((b) => ({ ...b, icons: b.icons.filter(({ id }) => id !== 'hobbies.walk') })));
	await load();
	expect((await db.goals.toArray()).length).toBe(2);
	expect(store.goals.map(({ id }) => id)).toEqual(['hobbies.music']);
});
