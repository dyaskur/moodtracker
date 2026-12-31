import { db, newId, type Block, type Entry, type Goal, type Med, type PlanStep, type Scale } from './db.ts';
import type { Theme } from './themes.ts';
import { KINDS, preferenceKeys, validCloudData, type Kind } from './cloud-contract.ts';
export { KINDS, preferenceKeys, type Kind } from './cloud-contract.ts';

export interface Preferences {
	language: 'en' | 'id'; theme: 'system' | 'light' | 'dark'; beans: Theme; weekStart: 0 | 1;
	conditions: string[]; scales: Scale[]; sleepTimes: boolean; noteFont: 'sans' | 'serif';
}
export const preferencesOf = (value: Preferences): Preferences => Object.fromEntries(preferenceKeys.map((key) => [key, value[key]])) as unknown as Preferences;
export type Data = Entry | Block | Med | Goal | PlanStep | Preferences | null;
export interface CloudAccount { id: 'account'; accountId: string; email: string; enabled: boolean; cursor: number; synced?: number; /** When it was connected, while that can be undone. */ joined?: number; /** Whether anything from another device came in since then. */ foreign?: true }
/** Its photos are those in cloudPhotos, which keeps the bytes of every day that was here when it was connected. */
export interface Before { id: 'before'; entries: Entry[]; blocks: Block[]; meds: Med[]; goals: Goal[]; plan: PlanStep[]; preferences: Preferences }
export interface CloudRecord { key: string; kind: Kind; id: string; revision: number; data: Data }
export interface Pending extends CloudRecord { operationId: string; next?: Data; conflict?: CloudRecord; rejected?: 'too_large' | 'invalid_record' | 'storage_full'; /** Bytes of the photo that didn't fit. */ needs?: number }
export const keyOf = (account: string, kind: Kind, id: string) => JSON.stringify([account, kind, id]);
export const equal = (a: unknown, b: unknown): boolean => {
	if (a === b) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
	const defined = (value: object) => Object.keys(value).filter((key) => (value as Record<string, unknown>)[key] !== undefined).sort();
	const keys = defined(a);
	const other = defined(b);
	return keys.length === other.length && keys.every((key, i) => key === other[i] && equal((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
};
export const tableOf = (kind: Kind) => db.table(kind === 'settings' ? 'preferences' : kind);
export const idOf = (kind: Kind, item: Exclude<Data, null>) => kind === 'entries' ? (item as Entry).date : kind === 'settings' ? 'preferences' : (item as Block).id;

/** Called inside the same transaction as the local change. The first request is immutable:
 * it may already have reached the server even if its response never reached this device. */
async function queue(account: CloudAccount, kind: Kind, id: string, data: Data) {
	const key = keyOf(account.accountId, kind, id);
	// These IDs cannot exist in the released API, so there is no remote deletion to send.
	if (data === null && !validCloudData(kind, id, null)) { await db.outbox.delete(key); return; }
	const pending = await db.outbox.get(key);
	if (kind === 'entries' && data) {
		for (const photo of (data as Entry).photos) {
			const saved = await db.photos.get(photo);
			if (!saved) throw new Error('A pending photo is missing.');
			const key = keyOf(account.accountId, 'entries', photo);
			if (!await db.cloudPhotos.get(key)) await db.cloudPhotos.add({ key, jpeg: saved.jpeg });
		}
	}
	if (pending?.rejected) await db.outbox.put({ key, kind, id, revision: pending.revision, data, operationId: newId() });
	else if (pending) await db.outbox.put({ ...pending, next: data });
	else {
		const remote = await db.cloudRecords.get(key);
		if (!remote || !equal(remote.data, data)) await db.outbox.put({ key, kind, id, revision: remote?.revision ?? 0, data, operationId: newId() });
	}
}

/** A single record, or a list when id is absent. Includes backup replacement/deletions.
 * Snapshotting a list is only needed for list edits; typing in a day reads just that day. */
export function trackedWrite(kind: Kind, id: string | undefined, save: () => Promise<unknown>) {
	return db.transaction('rw', db.tables, async () => {
		const account = await db.cloud.get('account');
		const table = tableOf(kind);
		const read = async () => {
			const items = id ? [await table.get(id)].filter(Boolean) : await table.toArray();
			return new Map<string, Data>(items.map((item) => [idOf(kind, item), kind === 'settings' ? item.data : item]));
		};
		const before = account ? await read() : new Map<string, Data>();
		await save();
		if (kind === 'settings') await db.meta.delete('cloud-preferences');
		if (!account) return;
		const after = await read();
		for (const key of new Set([...before.keys(), ...after.keys()])) {
			if (!equal(before.get(key) ?? null, after.get(key) ?? null)) await queue(account, kind, key, after.get(key) ?? null);
		}
	});
}

/** Restore changes all record tables together; its photo archive must outlive local removals. */
export async function trackedRestore(save: () => Promise<void>) {
	const account = await db.cloud.get('account');
	const before = new Map<Kind, Map<string, Data>>();
	if (account) for (const kind of KINDS.filter((kind) => kind !== 'settings')) before.set(kind, new Map((await tableOf(kind).toArray()).map((item) => [idOf(kind, item), item])));
	await save();
	if (account) for (const [kind, previous] of before) {
		const next = new Map<string, Data>((await tableOf(kind).toArray()).map((item) => [idOf(kind, item), item]));
		for (const id of new Set([...previous.keys(), ...next.keys()])) if (!equal(previous.get(id) ?? null, next.get(id) ?? null)) await queue(account, kind, id, next.get(id) ?? null);
	}
}

/** Ends the tie with an account that no longer exists. The journal itself stays. */
export const releaseAccount = () => db.transaction('rw', db.tables, async () => {
	await Promise.all([db.cloud, db.cloudRecords, db.outbox, db.cloudPhotos, db.before].map((table) => table.clear()));
	await deleteUnusedPhotos(await db.photos.toCollection().primaryKeys()); // those of a cloud version that was waiting for a choice
});

/** The same person with a new account: the earlier one was deleted, from here or from another device. */
export const replaced = (previous: { accountId: string; email: string }, account: { id: string; email: string }) =>
	previous.accountId !== account.id && previous.email.toLowerCase() === account.email.toLowerCase();
/** Someone else's account, which this journal can't sync with. */
export const mismatched = (previous: { accountId: string; email: string }, account: { id: string; email: string }) =>
	previous.accountId !== account.id && !replaced(previous, account);

/** `from` is the account that the person agreed to leave. Without it, a journal never goes to someone else's account. */
export async function bindAccount(account: { id: string; email: string }, preferences: Preferences, from?: string) {
	await db.transaction('rw', db.tables, async () => {
		let previous = await db.cloud.get('account');
		if (previous && (replaced(previous, account) || (previous.accountId !== account.id && previous.accountId === from))) { await releaseAccount(); previous = undefined; }
		if (previous && previous.accountId !== account.id) throw new Error('account_mismatch');
		const next: CloudAccount = { id: 'account', accountId: account.id, email: account.email, enabled: true, cursor: previous?.cursor ?? 0, synced: previous?.synced, joined: previous?.joined, foreign: previous?.foreign };
		await db.cloud.put(next);
		if (previous) return;
		const [entries, blocks, meds, goals, plan] = await Promise.all([db.entries.toArray(), db.blocks.toArray(), db.meds.toArray(), db.goals.toArray(), db.plan.toArray()]);
		if (entries.length || meds.length || goals.length || plan.length) { // otherwise there is nothing to go back to
			await db.before.put({ id: 'before', entries, blocks, meds, goals, plan, preferences });
			await db.cloud.update('account', { joined: Date.now() });
		}
		await db.preferences.put({ id: 'preferences', data: preferences });
		for (const kind of KINDS) for (const item of await tableOf(kind).toArray()) await queue(next, kind, idOf(kind, item), kind === 'settings' ? item.data : item);
	});
}

/** How long the journal from before a connection can be put back. After that it would replace weeks of new days. */
export const UNDO_DAYS = 30;
export const undoEnds = (joined: number) => joined + UNDO_DAYS * 86_400_000;
export const undoable = (account?: CloudAccount) => !!account?.joined && Date.now() < undoEnds(account.joined);

/** Drops the copy once nobody needs it: too old, or everything here reached a cloud that had nothing to combine with. */
export const cleanBefore = () => db.transaction('rw', db.cloud, db.before, db.outbox, async () => {
	const account = await db.cloud.get('account');
	if (!account?.joined || (undoable(account) && (account.foreign || await db.outbox.count()))) return;
	await db.before.clear();
	await db.cloud.update('account', { joined: undefined });
});

/** Puts back the journal as it was before it was connected, and ends the tie, or the next sync would combine the two again. Call in a transaction. */
export async function restoreBefore() {
	const before = await db.before.get('before');
	const account = await db.cloud.get('account');
	if (!before || !undoable(account)) throw new Error('undo_gone');
	const ids = before.entries.flatMap((day) => day.photos);
	const kept = await db.cloudPhotos.bulkGet(ids.map((id) => keyOf(account!.accountId, 'entries', id)));
	if (kept.some((photo) => !photo)) throw new Error('photo_unavailable');
	const tables = [db.entries, db.blocks, db.meds, db.goals, db.plan, db.photos, db.cloud, db.cloudRecords, db.outbox, db.cloudPhotos, db.before];
	await Promise.all(tables.map((table) => table.clear()));
	await db.photos.bulkPut(ids.map((id, i) => ({ id, jpeg: kept[i]!.jpeg })));
	await Promise.all([db.entries.bulkPut(before.entries), db.blocks.bulkPut(before.blocks), db.meds.bulkPut(before.meds), db.goals.bulkPut(before.goals), db.plan.bulkPut(before.plan)]);
	await db.preferences.put({ id: 'preferences', data: before.preferences });
	await db.meta.put({ id: 'cloud-preferences', value: JSON.stringify(before.preferences) }); // the settings follow from this, also after a crash
}

/** Saves what both versions became, based on the one in the cloud. Call in a transaction, with the photos of both on this device. */
export async function adopt(remote: CloudRecord, data: Data) {
	const account = await db.cloud.get('account');
	if (!account) throw new Error('conflict_changed');
	await db.cloudRecords.put(remote);
	await db.outbox.delete(remote.key);
	await putRecord({ ...remote, data });
	await queue(account, remote.kind, remote.id, data); // nothing if it is what the cloud has
}

/** Resolving a conflict always makes a new operation, based on the server version shown.
 * A newer local edit wins over the frozen outgoing snapshot when choosing this device. */
export async function chooseVersion(expected: Pending, mine: boolean | ((mine: Data, theirs: Data, days: Entry[], cloud: CloudRecord[]) => Data | undefined)) {
	await db.transaction('rw', db.tables, async () => {
		const key = expected.key;
		const pending = await db.outbox.get(key);
		if (!pending?.conflict || !equal(pending, expected)) throw new Error('conflict_changed');
		const remote = pending.conflict;
		const local = 'next' in pending ? pending.next! : pending.data;
		if (typeof mine === 'function') {
			const joined = mine(local, remote.data, await db.entries.toArray(), await db.cloudRecords.toArray());
			if (joined !== undefined) await adopt(remote, joined); // otherwise it keeps waiting for a choice
			return;
		}
		const data = mine ? local : remote.data;
		await db.cloudRecords.put(remote);
		await db.outbox.delete(key);
		if (mine && !equal(data, remote.data)) await db.outbox.put({ ...remote, data, operationId: newId() });
		else await putRecord(remote);
	});
}

export async function putRecord(record: CloudRecord) {
	if (record.kind === 'plan' && !equal(await tableOf(record.kind).get(record.id), record.data ?? undefined)) {
		await db.meta.put({ id: 'restore', value: newId() });
	}
	if (record.kind === 'settings') {
		if (record.data) {
			await db.preferences.put({ id: 'preferences', data: record.data as Preferences });
			await db.meta.put({ id: 'cloud-preferences', value: JSON.stringify(record.data) });
		}
	} else if (record.data === null) {
		await tableOf(record.kind).delete(record.id);
		if (record.kind === 'entries') await db.meta.put({ id: `deleted-${record.id}`, value: String(performance.timeOrigin + performance.now()) });
	}
	else await tableOf(record.kind).put(record.data);
}

/** Call after updating the entry, in its transaction: cloud entries may share immutable photo IDs. */
export async function deleteUnusedPhotos(ids: string[]) {
	const used = new Set((await db.entries.toArray()).flatMap((day) => day.photos));
	for (const pending of await db.outbox.toArray()) {
		if (pending.kind !== 'entries' || !pending.conflict?.data) continue;
		for (const id of (pending.conflict.data as Entry).photos) used.add(id);
	}
	for (const id of ids) if (!used.has(id)) await db.photos.delete(id);
}

export function recoverPreferences(apply: (data: Preferences) => void) {
	return db.transaction('rw', db.meta, db.preferences, async () => {
		const pending = await db.meta.get('cloud-preferences');
		if (!pending) return;
		const current = await db.preferences.get('preferences');
		if (current && equal(current.data, JSON.parse(pending.value))) apply(current.data);
		await db.meta.delete('cloud-preferences');
	});
}

/** Merge only fields edited in this window, inside the tracked-write transaction. */
export async function writePreferences(data: Preferences, base: Preferences, previous: Preferences, force: (keyof Preferences)[] = []) {
	let merged = data;
	await trackedWrite('settings', 'preferences', async () => {
		const current = (await db.preferences.get('preferences'))?.data ?? base;
		const patch = Object.fromEntries(preferenceKeys.filter((key) => force.includes(key) || !equal(data[key], base[key]) || !equal(data[key], previous[key])).map((key) => [key, data[key]]));
		merged = { ...current, ...patch };
		await db.preferences.put({ id: 'preferences', data: merged });
	});
	return merged;
}
