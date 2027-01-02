import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from './db.ts';
import { settings } from './settings.svelte.ts';
import { blank } from './store.svelte.ts';
import { bindAccount, cleanBefore, keyOf, preferencesOf, restoreBefore, undoable, UNDO_DAYS } from './sync-db.ts';

const date = '2026-12-22';
const undo = () => db.transaction('rw', db.tables, restoreBefore);
const later = (days: number) => vi.setSystemTime(Date.now() + days * 86_400_000);
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	await Promise.all(db.tables.map((table) => table.clear()));
	await db.entries.put({ ...blank(date), note: 'before' });
	await bindAccount({ id: 'a', email: 'a@example.test' }, preferencesOf(JSON.parse(JSON.stringify(settings))));
	await db.cloud.update('account', { enabled: false, foreign: true }); // paused, so no sync ever cleans up
	await db.entries.put({ ...blank(date), note: 'after' });
});
afterEach(() => { vi.useRealTimers(); });

test('connecting can be undone until the last day', async () => {
	later(UNDO_DAYS - 1);
	await cleanBefore();
	await undo();
	expect((await db.entries.get(date))?.note).toBe('before');
	expect(await db.cloud.count()).toBe(0);
});

test('an expired copy changes nothing and is dropped, also while sync is paused', async () => {
	later(UNDO_DAYS);
	await expect(undo()).rejects.toThrow('undo_gone');
	expect(undoable(await db.cloud.get('account'))).toBe(false);
	await cleanBefore();
	expect((await db.entries.get(date))?.note).toBe('after');
	expect(await db.before.count()).toBe(0);
	expect(await db.cloud.get('account')).toMatchObject({ accountId: 'a' });
});

test('the copy stays while uploads wait, and goes when nothing came from another device', async () => {
	await db.cloud.update('account', { foreign: undefined });
	await cleanBefore();
	expect(await db.before.count()).toBe(1);
	await db.outbox.clear();
	await cleanBefore();
	expect(await db.before.count()).toBe(0);
});

test('a journal moves to another account only from the one the person agreed to leave', async () => {
	const preferences = preferencesOf(JSON.parse(JSON.stringify(settings)));
	const bob = { id: 'b', email: 'b@example.test' };
	await db.cloudRecords.put({ key: 'old', kind: 'plan', id: 'care', revision: 3, data: null });
	for (const from of [undefined, 'c']) await expect(bindAccount(bob, preferences, from)).rejects.toThrow('account_mismatch');
	expect(await db.cloudRecords.count()).toBe(1);
	await bindAccount(bob, preferences, 'a');
	expect(await db.cloud.get('account')).toMatchObject({ accountId: 'b', enabled: true, cursor: 0 });
	expect(await db.cloudRecords.count()).toBe(0);
	expect(await db.outbox.get(keyOf('b', 'entries', date))).toMatchObject({ revision: 0, data: { note: 'after' } });
	expect((await db.outbox.toArray()).every(({ key }) => key.includes('"b"'))).toBe(true);
	await undo();
	expect((await db.entries.get(date))?.note).toBe('after'); // as it was before this move
});
