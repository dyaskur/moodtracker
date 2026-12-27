import { db, newId, type Block, type Entry, type Goal, type Med, type PlanStep, type Scale } from './db.ts';
import type { Theme } from './themes.ts';

export const KINDS = ['entries', 'blocks', 'meds', 'goals', 'plan', 'settings'] as const;
export type Kind = typeof KINDS[number];
export interface Preferences {
	language: 'en' | 'id'; theme: 'system' | 'light' | 'dark'; beans: Theme; weekStart: 0 | 1;
	conditions: string[]; scales: Scale[]; sleepTimes: boolean; noteFont: 'sans' | 'serif';
}
export const preferenceKeys = ['language', 'theme', 'beans', 'weekStart', 'conditions', 'scales', 'sleepTimes', 'noteFont'] as const;
export const preferencesOf = (value: Preferences): Preferences => Object.fromEntries(preferenceKeys.map((key) => [key, value[key]])) as unknown as Preferences;
export type Data = Entry | Block | Med | Goal | PlanStep | Preferences | null;
export interface CloudAccount { id: 'account'; accountId: string; email: string; enabled: boolean; cursor: number; synced?: number }
export interface CloudRecord { key: string; kind: Kind; id: string; revision: number; data: Data }
export interface Pending extends CloudRecord { operationId: string; next?: Data; conflict?: CloudRecord }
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
	const pending = await db.outbox.get(key);
	if (kind === 'entries' && data) {
		for (const photo of (data as Entry).photos) {
			const saved = await db.photos.get(photo);
			if (!saved) throw new Error('A pending photo is missing.');
			await db.cloudPhotos.put({ key: keyOf(account.accountId, 'entries', photo), jpeg: saved.jpeg });
		}
	}
	if (pending) await db.outbox.put({ ...pending, next: data });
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

export async function bindAccount(account: { id: string; email: string }, preferences: Preferences) {
	await db.transaction('rw', db.tables, async () => {
		const previous = await db.cloud.get('account');
		if (previous && previous.accountId !== account.id) throw new Error('account_mismatch');
		const next: CloudAccount = { id: 'account', accountId: account.id, email: account.email, enabled: true, cursor: previous?.cursor ?? 0, synced: previous?.synced };
		await db.cloud.put(next);
		if (previous) return;
		await db.preferences.put({ id: 'preferences', data: preferences });
		for (const kind of KINDS) for (const item of await tableOf(kind).toArray()) await queue(next, kind, idOf(kind, item), kind === 'settings' ? item.data : item);
	});
}

/** Resolving a conflict always makes a new operation, based on the server version shown.
 * A newer local edit wins over the frozen outgoing snapshot when choosing this device. */
export async function chooseVersion(key: string, mine: boolean) {
	await db.transaction('rw', db.tables, async () => {
		const pending = await db.outbox.get(key);
		if (!pending?.conflict) return;
		const remote = pending.conflict;
		const data = mine ? ('next' in pending ? pending.next! : pending.data) : remote.data;
		await db.cloudRecords.put(remote);
		await db.outbox.delete(key);
		if (mine && !equal(data, remote.data)) await db.outbox.put({ ...remote, data, operationId: newId() });
		else await putRecord(remote);
	});
}

export async function putRecord(record: CloudRecord) {
	if (record.kind === 'settings') {
		if (record.data) {
			await db.preferences.put({ id: 'preferences', data: record.data as Preferences });
			await db.meta.put({ id: 'cloud-preferences', value: JSON.stringify(record.data) });
		}
	} else if (record.data === null) await tableOf(record.kind).delete(record.id);
	else await tableOf(record.kind).put(record.data);
}
