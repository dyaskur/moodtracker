import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { makeBackup, readBackup, restore } from './backup.ts';
import { validCloudData } from './cloud-contract.ts';
import { changeGoal, due, scheduled, toggleGoal } from './daily-goals.ts';
import { addDays } from './dates.ts';
import { db } from './db.ts';
import { entries, load, saveBlocks, store } from './store.svelte.ts';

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
