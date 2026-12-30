import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { makeBackup, readBackup, restore } from './backup.ts';
import { separate, validCloudData } from './cloud-contract.ts';
import { changeGoal, due, mergeVersions, scheduled, toggleGoal } from './daily-goals.ts';
import { addDays } from './dates.ts';
import { db, type DailyGoal } from './db.ts';
import { entries, load, saveBlocks, saveEntry, store } from './store.svelte.ts';

const today = store.today;
const yesterday = addDays(today, -1);
const tomorrow = addDays(today, 1);
const block = () => store.blocks.find((b) => b.kind === 'dailyGoals')!;
const walk = { name: 'Walk', emoji: '🚶', daily: true, reminder: '09:30' };

beforeEach(async () => {
	await db.delete();
	await db.open();
	await load();
});

test('one-time and daily goals respect local days, reminders and hidden blocks', async () => {
	await changeGoal(today, 'walk', walk);
	await changeGoal(today, 'read', { ...walk, name: 'Read', daily: false });
	expect(scheduled(block(), yesterday)).toHaveLength(0);
	expect(scheduled(block(), tomorrow).map(g => g.id)).toEqual(['walk']);
	expect(due(block(), today, '09:29', [])).toHaveLength(0);
	expect(due(block(), today, '09:30', ['read'])).toHaveLength(1);
	expect(due({ ...block(), hidden: true }, today, '10:00', [])).toHaveLength(0);
	await toggleGoal(today, 'walk');
	expect(entries.get(today)?.dailyGoals).toEqual(['walk']);
	expect(entries.get(tomorrow)).toBeUndefined();
	await toggleGoal(today, 'walk');
	expect(entries.has(today)).toBe(false);
});

test('editing and stopping preserve earlier names and checks', async () => {
	await saveBlocks(store.blocks.map(b => b.kind === 'dailyGoals' ? { ...b, tasks: [{ id: 'walk', from: yesterday, name: 'Stroll', emoji: '🌱' }] } : b));
	await toggleGoal(yesterday, 'walk');
	await changeGoal(today, 'walk', walk);
	expect(scheduled(block(), today)[0].name).toBe('Walk');
	await changeGoal(today, 'walk');
	expect(scheduled(block(), today)).toEqual([]);
	expect(scheduled(block(), yesterday)[0].name).toBe('Stroll');
	expect(entries.get(yesterday)?.dailyGoals).toEqual(['walk']);
});

test('goals and checks pass cloud validation and survive backup merge', async () => {
	await changeGoal(today, 'walk', walk);
	await toggleGoal(today, 'walk');
	expect(validCloudData('blocks', block().id, block())).toBe(true);
	expect(validCloudData('entries', today, entries.get(today))).toBe(true);
	const file = await makeBackup({ theme: 'system', beans: 'classic', weekStart: 0, conditions: [], scales: [] });
	await db.delete();
	await db.open();
	await load();
	await restore(await readBackup(file), 'merge');
	expect(scheduled(block(), today)[0].name).toBe('Walk');
	expect(entries.get(today)?.dailyGoals).toEqual(['walk']);
});

test('merging keeps later versions, stops and checked days, without two versions on a day', () => {
	const goal = (from: string, until?: string, name = 'Walk') => ({ id: 'walk', name, emoji: '🚶', from, until });
	const days = (...dates: string[]) => dates.map((date) => ({ date, dailyGoals: ['walk'] }));
	const [d1, d2, d3, d5] = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'];
	const renamed = [goal(d1, d3), goal(d3, undefined, 'Stroll')];
	// Stopped here, renamed there: the later version and its check come along.
	expect(mergeVersions([goal(d1, d2)], renamed, days(d3))).toEqual([goal(d1, d2), goal(d3, undefined, 'Stroll')]);
	// A day that was checked there after the stop here can still show its goal.
	expect(mergeVersions([goal(d1, d2)], renamed, days(d2))).toEqual([goal(d1, d2), goal(d2, d3), goal(d3, undefined, 'Stroll')]);
	expect(mergeVersions([goal(d1)], renamed, [])).toEqual(renamed);
	expect(mergeVersions(renamed, [goal(d1)], [])).toEqual(renamed);
	expect(mergeVersions([goal(d1, d2)], [goal(d1)], [])).toEqual([goal(d1, d2)]); // an older backup doesn't restart it
	expect(mergeVersions(renamed, [goal(d1, d5)], [])).toEqual([goal(d1, d3), goal(d3, d5, 'Stroll')]);
	for (const merged of [mergeVersions(renamed, [goal(d2), goal(d5)], days(d1, d2, d3, d5))]) expect(separate(merged)).toBe(true);
});

test('overlapping versions and repeated checks are refused, by the cloud and in a backup', async () => {
	const settings = { theme: 'system', beans: 'classic', weekStart: 0, conditions: [], scales: [] } as const;
	const goal = { id: 'walk', name: 'Walk', emoji: '🚶' };
	const accepted = async () => {
		const backup = makeBackup({ ...settings, conditions: [], scales: [] }).then(readBackup); // both check the file
		return [validCloudData('blocks', block().id, block()), await backup.then(() => true, () => false)];
	};
	const set = (tasks: DailyGoal[]) => saveBlocks(store.blocks.map((b) => (b.kind === 'dailyGoals' ? { ...b, tasks } : b)));
	await set([{ ...goal, from: yesterday, until: today }, { ...goal, from: today }]);
	expect(await accepted()).toEqual([true, true]);
	await set([{ ...goal, from: yesterday }, { ...goal, from: today }]);
	expect(await accepted()).toEqual([false, false]);
	await set([]);
	await saveEntry(today, (entry) => { entry.dailyGoals = ['walk', 'walk']; });
	expect(validCloudData('entries', today, entries.get(today))).toBe(false);
	expect((await accepted())[1]).toBe(false);
});

test('a daily goal that ended after one day is not a one-time goal', async () => {
	await saveBlocks(store.blocks.map((b) => (b.kind === 'dailyGoals' ? { ...b, tasks: [{ id: 'walk', from: yesterday, name: 'Walk', emoji: '🚶' }] } : b)));
	await changeGoal(today, 'walk', { ...walk, daily: false });
	expect(scheduled(block(), yesterday)[0].once).toBeUndefined();
	expect(scheduled(block(), today)[0].once).toBe(true);
});
