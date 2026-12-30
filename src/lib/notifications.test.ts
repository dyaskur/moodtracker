import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { makeBackup, readBackup, validCloudData } from './backup.ts';
import { changeGoal } from './daily-goals.ts';
import { addDays } from './dates.ts';
import { db } from './db.ts';
import { logMed, markDose } from './meds.ts';
import { applyResponse, reducedPlan, reminderPlan, validTimes } from './notifications.ts';
import { settings } from './settings.svelte.ts';
import { entries, load, saveEntry, saveMeds, store } from './store.svelte.ts';

const med = { id: 'abc', name: 'Private drug', dose: 'private dose', perDay: 2, order: 0 };
const date = store.today;
const action = { date, slot: 1, decision: 'taken', med: med.id, count: 2, key: 'one' };
const rules = () => reminderPlan().rules;

beforeEach(async () => {
	await db.delete();
	await db.open();
	await load();
	await saveMeds([med]);
	Object.assign(settings.notifications, { meds: true, goals: false, journal: false, mood: false, weekly: false, details: false, doses: { abc: ['08:00', '19:30'] } });
});

test('only complete ordered schedules for active scheduled medication are used', async () => {
	expect(rules().map(r => r.time)).toEqual(['08:00', '19:30']);
	for (const times of [['', '18:00'], ['20:00', '18:00'], ['08:00', '08:00'], ['09:00'], ['08:00', '24:00']]) {
		expect(validTimes(times, 2)).toBe(false);
	}
	await saveMeds([{ ...med, perDay: 1 }]); // fewer doses than times
	expect(rules().map(r => r.time)).toEqual(['08:00']);
	await saveMeds([{ ...med, until: date }]);
	expect(rules()).toHaveLength(0);
	await saveMeds([{ ...med, perDay: 0 }]);
	expect(rules()).toHaveLength(0);
});

test('second dose, repeated action, skip and manual correction preserve the journal and sync', async () => {
	await saveEntry(date, e => { e.note = 'private note'; e.mood = 4; });
	await applyResponse(action);
	await applyResponse(action);
	expect(rules().map(r => r.done)).toEqual([false, true]);
	await applyResponse({ ...action, slot: 0, decision: 'skip' });
	await load();
	const entry = entries.get(date)!;
	expect(entry).toMatchObject({ mood: 4, note: 'private note', meds: { abc: { taken: 1, slots: 'st', of: 2 } } });
	expect(validCloudData('entries', date, entry)).toBe(true);
	const backup = await readBackup(await makeBackup(settings));
	expect(backup.entries[0].meds?.abc.slots).toBe('st');
	await markDose(date, med, 0, 't');
	expect(entries.get(date)?.meds?.abc.taken).toBe(2);
	await markDose(date, med, 1, '-');
	expect(rules().map(r => r.done)).toEqual([true, false]);
});

test('old count-only days, late actions and wrong schedules', async () => {
	await logMed(date, med, 1);
	expect(rules().map(r => r.done)).toEqual([true, false]);
	await applyResponse({ ...action, count: 3 });
	expect(entries.get(date)?.meds?.abc.taken).toBe(1);
	const yesterday = addDays(date, -1);
	await applyResponse({ ...action, date: yesterday });
	expect(entries.get(yesterday)?.meds?.abc.slots).toBe('-t');
	expect(entries.get(date)?.meds?.abc.taken).toBe(1);
});

test('all five categories, completed activities, privacy and weekly history', async () => {
	Object.assign(settings.notifications, { goals: true, mood: true, journal: true, weekly: true });
	await changeGoal(date, 'walk', { daily: false, name: 'Private goal', emoji: '🌱', reminder: '10:00' });
	await saveEntry(date, e => { e.mood = 3; e.note = 'secret text'; e.dailyGoals = ['walk']; });
	await saveEntry(addDays(date, -7), e => { e.mood = 2; });
	expect(new Set(rules().map(r => r.kind)).size).toBe(5);
	expect(rules().filter(r => r.done).map(r => r.kind)).toEqual(['goals', 'mood', 'journal']);
	expect(rules().find(r => r.kind === 'goals')?.until).toBe(addDays(date, 1));
	expect(JSON.stringify(reminderPlan())).not.toMatch(/private|secret/i);
	expect(reminderPlan().days).toEqual([]);
	settings.notifications.details = true;
	expect(reminderPlan().days).toEqual([date]);
	expect(JSON.stringify(reminderPlan())).toContain(med.name);
	expect(JSON.stringify(reminderPlan())).not.toContain('secret text');
});

test('while saving fails, reminders can be switched off or made private, but nothing unsaved is used', async () => {
	Object.assign(settings.notifications, { mood: true, details: true });
	const last = reminderPlan();
	await saveEntry(date, e => { e.mood = 4; });
	Object.assign(settings.notifications, { mood: false, journal: true, details: false });
	const reduced = reducedPlan(last, reminderPlan());
	expect(reduced.rules.map(r => r.id)).toEqual(['med-abc-0', 'med-abc-1']);
	expect(JSON.stringify(reduced)).not.toMatch(/private/i);
	expect(reduced.days).toEqual([]);
	settings.notifications.mood = true;
	expect(reducedPlan(last, reminderPlan()).rules.find(r => r.id === 'mood')?.done).toBe(false);
});

test('a restored day with more than four doses keeps a valid count', async () => {
	await saveEntry(date, e => { e.meds = { abc: { dose: '', taken: 1, of: 5 } }; });
	await markDose(date, med, 1, 't');
	expect(entries.get(date)?.meds?.abc).toEqual({ dose: '', taken: 2, of: 5 });
	await logMed(date, med, 5, 'ttttt'); // "Take all"
	expect(entries.get(date)?.meds?.abc).toEqual({ dose: '', taken: 5, of: 5 });
	expect(validCloudData('entries', date, entries.get(date)!)).toBe(true);
});
