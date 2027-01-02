import { liveQuery } from 'dexie';
import { callApi, forgetToken } from './cloud-api.ts';
import { MAX_RECORD, validCloudData } from './cloud-contract.ts';
import { imageType } from './image-type.ts';
import { findPurchases, forgetPurchase, restorePurchases, unfinished } from './play-store.ts';
import { db, newId, type Entry } from './db.ts';
import { tidyMeds } from './join-meds.ts';
import { combine } from './merge.ts';
import { applyCloudPreferences, preferenceSave, savePreferences, settings } from './settings.svelte.ts';
import { changeEverything, store } from './store.svelte.ts';
import { adopt, bindAccount, chooseVersion, cleanBefore, deleteUnusedPhotos, equal, KINDS, keyOf, preferencesOf, putRecord, releaseAccount, replaced, restoreBefore, type CloudAccount, type CloudRecord, type Pending } from './sync-db.ts';
import { sync } from './sync-state.svelte.ts';
export { sync } from './sync-state.svelte.ts';

// Local integration is opt-in in builds until the production API has been provisioned.
export const cloudAvailable = import.meta.env.DEV || import.meta.env.VITE_CLOUD_SYNC === 'true';

async function request(path: string, options?: RequestInit, accountId?: string) {
	const response = await callApi(path, { ...options, headers: { ...options?.headers, ...(accountId ? { 'X-Moodtracker-Account': accountId } : {}) }, signal: AbortSignal.timeout(30_000) });
	if (response.status === 401) { sync.session = undefined; throw new Error('login_required'); }
	if (response.status === 402) throw new Error('payment_required');
	if (response.status === 403 && (await response.clone().json()).error === 'account_mismatch') throw new Error('account_mismatch');
	if (!response.ok && ![409, 413, 415].includes(response.status)) throw new Error('connection_failed');
	return response;
}

export async function checkSession() {
	const response = await callApi('session', { signal: AbortSignal.timeout(15_000) });
	if (!response.ok) throw new Error('connection_failed');
	const { account, billing } = await response.json();
	if (account === null) { sync.session = undefined; return; }
	if (!account || typeof account.id !== 'string' || typeof account.email !== 'string') throw new Error('invalid_response');
	sync.session = { id: account.id, email: account.email, ...(billing && { billing }) };
}

function checked(account: { accountId: string }, value: unknown): CloudRecord {
	const record = value as CloudRecord;
	if (!record || !KINDS.includes(record.kind) || typeof record.id !== 'string'
		|| !Number.isSafeInteger(record.revision) || record.revision < 0 || !validCloudData(record.kind, record.id, record.data)) throw new Error('invalid_response');
	return { key: keyOf(account.accountId, record.kind, record.id), kind: record.kind, id: record.id, revision: record.revision, data: record.data };
}

async function photos(account: CloudAccount, record: CloudRecord, files = new Map<string, ArrayBuffer>()) {
	if (record.kind !== 'entries' || !record.data) return files;
	for (const id of (record.data as Entry).photos) {
		if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new Error('invalid_response');
		if (files.has(id)) continue;
		const saved = await db.photos.get(id);
		if (saved) { files.set(id, saved.jpeg); continue; }
		const response = await request(`photos/${encodeURIComponent(id)}`, undefined, account.accountId);
		if (!response.ok) throw new Error('photo_unavailable');
		const jpeg = await response.arrayBuffer();
		const bytes = new Uint8Array(jpeg);
		if (jpeg.byteLength > 5 * 1024 * 1024 || !imageType(bytes)) throw new Error('invalid_response');
		files.set(id, jpeg);
	}
	return files;
}

/** For what changes the journal on this device. It blocks the whole app for a moment and reads everything again, so never call it for the sync's own notes. */
async function apply(change: () => Promise<unknown>) {
	const refreshed = await changeEverything(change, false);
	await applyCloudPreferences();
	if (!refreshed) throw new Error('reload_required');
}

// Call in the adoption transaction, after fetching bytes but before retiring pending work.
async function keepPhotos(record: CloudRecord, files: Map<string, ArrayBuffer>) {
	if (record.kind !== 'entries' || !record.data) return;
	for (const id of (record.data as Entry).photos) if (!await db.photos.get(id)) {
		const jpeg = files.get(id);
		if (!jpeg) throw new Error('photo_unavailable');
		await db.photos.put({ id, jpeg });
	}
}

/** The changes after the cursor, at most 100 at a time. */
async function changes({ accountId, cursor }: { accountId: string; cursor: number }): Promise<{ records: CloudRecord[]; cursor: number; hasMore: boolean }> {
	const page = await (await request(`changes?cursor=${cursor}`, undefined, accountId)).json();
	if (!Array.isArray(page.changes) || page.changes.length > 100 || typeof page.hasMore !== 'boolean'
		|| !Number.isSafeInteger(page.cursor) || page.cursor < cursor || (page.hasMore && page.cursor === cursor)) throw new Error('invalid_response');
	return { records: page.changes.map((value: unknown) => checked({ accountId }, value)), cursor: page.cursor, hasMore: page.hasMore };
}

/** How many days are only here, only in the account, and in both. Changes nothing, here or there. */
export async function previewConnect(accountId: string) {
	const cloud = new Set<string>();
	for (let page = { cursor: 0, hasMore: true }; page.hasMore;) {
		const next = await changes({ accountId, cursor: page.cursor });
		for (const { kind, id, data } of next.records) if (kind === 'entries') { if (data) cloud.add(id); else cloud.delete(id); }
		page = next;
	}
	const here = await db.entries.toCollection().primaryKeys();
	const both = here.filter((date) => cloud.has(date)).length;
	return { here: here.length - both, cloud: cloud.size - both, both };
}

async function pull(account: CloudAccount) {
	for (;;) {
		const page = await changes(account);
		const known = await db.cloudRecords.bulkGet(page.records.map(({ key }) => key));
		const records = page.records.filter(({ revision }, i) => !known[i] || known[i].revision < revision); // without our own changes, which come back after they were sent
		const files = new Map<string, ArrayBuffer>();
		for (const record of records) await photos(account, record, files);
		if (records.length) await apply(async () => {
			for (const record of records) {
				const previous = await db.cloudRecords.get(record.key);
				if (previous && previous.revision >= record.revision) continue;
				await db.cloudRecords.put(record);
				const pending = await db.outbox.get(record.key);
				if (!pending || !equal(pending.data, record.data)) await db.cloud.update('account', { foreign: true }); // the same data is our own, from a request without an answer
				// Retain bytes only for an adopted entry or an explicit cloud conflict.
				if (!pending || pending.conflict) await keepPhotos(record, files);
				if (!pending) await putRecord(record);
				else if (pending.conflict) await db.outbox.put({ ...pending, conflict: record });
			}
			await db.cloud.update('account', { cursor: page.cursor });
		});
		else if (page.cursor !== account.cursor) await db.cloud.update('account', { cursor: page.cursor });
		account.cursor = page.cursor;
		if (!page.hasMore) break;
	}
	// A cache entry can be evicted or lost independently of the server cursor.
	const available = new Set(await db.photos.toCollection().primaryKeys());
	for (const day of await db.entries.toArray()) {
		if (day.photos.every((id) => available.has(id))) continue;
		const record = await db.cloudRecords.get(keyOf(account.accountId, 'entries', day.date));
		if (!record?.data) continue;
		const files = await photos(account, record);
		await db.transaction('rw', db.photos, () => keepPhotos(record, files));
	}
}

async function push(account: CloudAccount, pending: Pending, everyPhoto = false): Promise<void> {
	const body = JSON.stringify({ operationId: pending.operationId, kind: pending.kind, id: pending.id, baseRevision: pending.revision, data: pending.data });
	const reject = (reason: Pending['rejected'], needs?: number) => db.transaction('rw', db.outbox, async () => {
		const latest = await db.outbox.get(pending.key);
		if (!latest || latest.operationId !== pending.operationId) return;
		// Only a definitive refusal permits replacing an immutable request.
		await db.outbox.put('next' in latest
			? { key: latest.key, kind: latest.kind, id: latest.id, revision: latest.revision, data: latest.next!, operationId: newId() }
			: { ...latest, rejected: reason, ...(needs && { needs }) });
	});
	if (!validCloudData(pending.kind, pending.id, pending.data)) { await reject('invalid_record'); return; }
	if (new TextEncoder().encode(body).byteLength > MAX_RECORD) { await reject('too_large'); return; }
	// Photos never change, so those of the version in the cloud are already there.
	let full = 0;
	const there = everyPhoto ? undefined : (await db.cloudRecords.get(pending.key))?.data as Entry | null | undefined;
	if (pending.kind === 'entries' && pending.data) for (const id of (pending.data as Entry).photos) {
		if (there?.photos.includes(id)) continue;
		const file = await db.cloudPhotos.get(keyOf(account.accountId, 'entries', id));
		if (!file) throw new Error('photo_unavailable');
		const bytes = new Uint8Array(file.jpeg);
		const type = imageType(bytes);
		if (bytes.byteLength > 5 * 1024 * 1024 || !type) { await reject('invalid_record'); return; }
		const response = await request(`photos/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': type }, body: file.jpeg }, account.accountId);
		if (response.status === 413) { full = bytes.byteLength; break; } // an earlier try may have been saved, so still ask
		if (response.status === 415 && type === 'image/jpeg') { await reject('invalid_record'); return; } // an older server doesn't know WebP yet, so that waits
		if (!response.ok) throw new Error('photo_unavailable');
	}
	const response = await request('operations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }, account.accountId);
	if (response.status === 413) { await reject('too_large'); return; }
	const result = await response.json();
	if (result.error === 'photo_not_uploaded' && full) { await reject('storage_full', full); return; }
	if (result.error === 'photo_not_uploaded' && !everyPhoto) return push(account, pending, true);
	let record = checked(account, result.record);
	if (record.key !== pending.key || !['applied', 'conflict'].includes(result.status)) throw new Error('invalid_response');
	if (result.status === 'applied' && (record.revision !== pending.revision + 1 || !equal(record.data, pending.data))) throw new Error('invalid_response');
	const known = await db.cloudRecords.get(record.key);
	// This device made its version without knowing there was one in the cloud, as when a journal is connected for the first time.
	// Neither replaces the other, so they are joined. Later edits of one version wait for a choice instead: joining could bring back what was removed.
	const join = result.status === 'conflict' && pending.revision === 0;
	const newer = known && known.revision > record.revision ? known : undefined;
	const files = newer || join ? await photos(account, newer ?? record) : new Map<string, ArrayBuffer>();
	// Returns false, with nothing saved, if this changes the journal on this device and `journal` doesn't allow that.
	const settle = async (journal: boolean) => {
		const latest = await db.outbox.get(pending.key);
		if (!latest || latest.operationId !== pending.operationId) return true;
		const previous = await db.cloudRecords.get(record.key);
		if (result.status === 'conflict' && previous && previous.revision > record.revision) record = previous;
		const mine = 'next' in latest ? latest.next! : latest.data;
		const edited = 'next' in latest && !equal(latest.next, record.data);
		const differs = result.status === 'conflict' && !equal(mine, record.data);
		if (!journal && (differs ? join : !edited && previous && previous.revision > record.revision)) return false;
		if (differs) {
			await db.cloud.update('account', { foreign: true });
			const joined = join ? combine(record.kind, record.id, mine, record.data, await db.entries.toArray(), await db.cloudRecords.toArray()) : undefined;
			if (joined !== undefined) {
				await keepPhotos(record, files);
				await adopt(record, joined);
				return true;
			}
			await db.outbox.put({ ...latest, conflict: record });
			return true;
		}
		if (!previous || previous.revision < record.revision) await db.cloudRecords.put(record);
		await db.outbox.delete(record.key);
		if (edited) await db.outbox.put({ ...record, data: latest.next!, operationId: newId() });
		else if (previous && previous.revision > record.revision) {
			await keepPhotos(previous, files);
			await putRecord(previous);
		}
		return true;
	};
	// Nearly every upload ends here, so that a year of days doesn't block the app 365 times.
	if (!await db.transaction('rw', db.cloud, db.cloudRecords, db.outbox, () => settle(false))) await apply(() => settle(true));
}

export async function synchronize() {
	if (sync.busy || !cloudAvailable) return;
	sync.busy = true;
	sync.error = '';
	try {
		if (!navigator.locks) throw new Error('browser_unsupported');
		await navigator.locks.request('moodtracker-sync', async () => {
			const account = await db.cloud.get('account');
			if (!account?.enabled) return;
			if (store.reloadRequired || store.saveFailed) await changeEverything(async () => {}, false);
			if (store.reloadRequired) throw new Error('reload_required');
			await applyCloudPreferences();
			await savePreferences();
			if (store.saveFailed || preferenceSave.failed) throw new Error('local_save_failed');
			await checkSession();
			if (!sync.session) throw new Error('login_required');
			if (sync.session.id !== account.accountId) throw new Error(replaced(account, sync.session) ? 'account_replaced' : 'account_mismatch');
			const { billing } = sync.session;
			if (billing?.plan === 'free') throw new Error('payment_required');
			await pull(account);
			await tidyMeds();
			// Room for more photos again, after a cleanup.
			const room = billing ? billing.limit - billing.used : Infinity;
			await db.outbox.filter((item) => item.rejected === 'storage_full' && (item.needs ?? 0) <= room).modify((item) => { delete item.rejected; delete item.needs; });
			const waiting = () => db.outbox.filter((item) => item.key === keyOf(account.accountId, item.kind, item.id) && !item.conflict && !item.rejected);
			let total = await waiting().count();
			// Each iteration rereads the durable queue: edits during a request become the next operation.
			for (let done = 0; ;) {
				const pending = await waiting().first();
				if (!pending) break;
				sync.progress = { done, total: Math.max(total, done + 1) };
				await push(account, pending);
				if ((await db.outbox.get(pending.key))?.rejected) total--; // it stays here, so it was not sent
				else done++;
			}
			sync.progress = undefined;
			await pull(account);
			await db.cloud.update('account', { synced: Date.now() });
			await cleanBefore();
		});
	} catch (error) { sync.error = error instanceof Error ? error.message : 'connection_failed'; }
	finally {
		sync.busy = false;
		sync.progress = undefined;
		// An edit can arrive after the queue was drained but while the final pull was still in flight.
		if (!sync.error && sync.account?.enabled && sync.pending > sync.conflicts.length + sync.rejected.length) queueMicrotask(() => void synchronize());
	}
}

/** `onbound` is called once this journal belongs to the account. The first sync can still take minutes then, and nobody has to wait for it. */
export async function connectCloud(expectedAccount: string, from?: string, onbound?: () => void) {
	await checkSession();
	if (!sync.session) throw new Error('login_required');
	if (sync.session.id !== expectedAccount) throw new Error('account_changed');
	const account = { id: sync.session.id, email: sync.session.email };
	await navigator.locks.request('moodtracker-sync', () => bindAccount(account, preferencesOf(JSON.parse(JSON.stringify(settings))), from));
	const syncing = synchronize(); // busy from here on, so that no screen shows a pause in between
	onbound?.();
	await syncing;
}

/** Puts this device back as it was before it was connected. The account keeps the combined journal. */
export async function undoConnect() {
	await navigator.locks.request('moodtracker-sync', async () => {
		const refreshed = await changeEverything(restoreBefore);
		sync.error = '';
		await applyCloudPreferences();
		if (!refreshed) throw new Error('reload_required');
	});
}

export async function disconnectCloud() {
	await navigator.locks.request('moodtracker-sync', async () => {
		await db.cloud.update('account', { enabled: false });
		// Local pause must work offline; an expired server session is harmless until explicitly reconnected.
		try { await request('auth/logout', { method: 'POST' }); } catch { /* paused locally */ }
		sync.session = undefined;
		sync.error = '';
		await forgetToken();
	});
}

let deleting: string | undefined; // the account whose deletion was sent without an answer

/** Deletes the account and everything synced with it. The journal on this device stays. */
export async function deleteCloudAccount(expected: string) {
	await navigator.locks.request('moodtracker-sync', async () => {
		await checkSession();
		const account = sync.session;
		// Its login is gone since the last attempt, so that one did arrive.
		if (!account && deleting !== expected) throw new Error('login_required');
		if (account) {
			if (account.id !== expected) throw new Error('account_changed');
			try { await request('account/delete', { method: 'POST' }, expected); }
			catch (error) {
				if (error instanceof Error && ['login_required', 'account_mismatch'].includes(error.message)) throw error;
				deleting = expected;
				await checkSession();
				if (sync.session) throw new Error('connection_failed');
			}
		}
		deleting = undefined;
		await forgetToken().catch(() => {}); // it stopped working with the account
		forgetPurchase();
		sync.session = undefined;
		sync.error = '';
		// A journal that belongs to another account keeps its own tie.
		const local = await db.cloud.get('account');
		if (local && (local.accountId === expected || (account && replaced(local, account)))) await releaseAccount();
	});
}

/** The photos of the version in the cloud, so that the person can see what there is to choose from. */
export async function loadPhotos({ key, conflict }: Pending) {
	const account = await db.cloud.get('account');
	if (!account || !conflict) return;
	const files = await photos(account, conflict);
	await db.transaction('rw', db.outbox, db.photos, async () => {
		if (equal((await db.outbox.get(key))?.conflict, conflict)) await keepPhotos(conflict, files); // otherwise nothing would remove them again
	});
}

/** `keep` names the photos to keep when both versions together have too many for one day. */
export async function resolveCloud(expected: Pending, choice: 'mine' | 'cloud' | 'both', keep?: string[]) {
	// Snapshot the versions the person chose, before waiting for another tab's sync lock.
	expected = JSON.parse(JSON.stringify(expected));
	await navigator.locks.request('moodtracker-sync', async () => {
		const account = await db.cloud.get('account');
		if (!account || !expected.conflict) return;
		const files = choice === 'mine' ? new Map<string, ArrayBuffer>() : await photos(account, expected.conflict);
		await apply(async () => {
			if (choice !== 'mine') await keepPhotos(expected.conflict!, files);
			await chooseVersion(expected, choice === 'both' ? (...versions) => combine(expected.kind, expected.id, ...versions, keep) : choice === 'mine');
			if (expected.kind === 'entries') await deleteUnusedPhotos([expected.data, expected.next, expected.conflict!.data].flatMap((day) => (day as Entry | null | undefined)?.photos ?? []));
		});
	});
	await synchronize();
}

/** Joins every conflict that can be joined, all in one transaction. The others keep waiting for a choice. */
export async function combineAll() {
	await navigator.locks.request('moodtracker-sync', async () => {
		const account = await db.cloud.get('account');
		if (!account) return;
		const files = new Map<string, ArrayBuffer>();
		for (const { conflict } of await db.outbox.toArray()) if (conflict) await photos(account, conflict, files);
		await apply(async () => {
			const days = await db.entries.toArray();
			const cloud = await db.cloudRecords.toArray();
			for (const item of await db.outbox.toArray()) {
				if (!item.conflict) continue;
				const joined = combine(item.kind, item.id, 'next' in item ? item.next! : item.data, item.conflict.data, days, cloud);
				if (joined === undefined) continue;
				await keepPhotos(item.conflict, files);
				// A transaction inside this one. With adopt() alone, Dexie forgets after the first day that it is in one, and then the rest isn't saved together.
				await db.transaction('rw', db.tables, () => adopt(item.conflict!, joined));
			}
		});
	});
	await synchronize();
}

/** One app-wide observer, not one per settings visit. No polling or requests for local-only users. */
export function startSync() {
	if (!cloudAvailable) return () => {};
	let timer: ReturnType<typeof setTimeout>;
	const subscription = liveQuery(async () => ({ account: await db.cloud.get('account'), pending: await db.outbox.toArray() })).subscribe({
		next({ account, pending }) {
			sync.account = account;
			sync.pending = pending.length;
			sync.conflicts = pending.filter((item) => item.conflict);
			sync.rejected = pending.filter((item) => item.rejected);
			clearTimeout(timer);
			if (account?.enabled && pending.some((item) => !item.conflict && !item.rejected) && !sync.busy) timer = setTimeout(() => void synchronize(), 1000);
		}, error() { sync.error = 'local_save_failed'; }
	});
	const start = async () => {
		void cleanBefore().catch(() => {}); // also while sync is paused
		if (unfinished()) try {
			await checkSession();
			if (sync.session) { await restorePurchases(sync.session.id); await checkSession(); }
		} catch { /* tried again next time */ }
		await synchronize();
		// Only for people who sync: the others have no session here.
		if (sync.session?.billing) try {
			if (await findPurchases(sync.session.id, sync.session.billing.plan === 'free')) await synchronize();
		} catch { /* not theirs, or tried again later */ }
	};
	const resume = () => { if (document.visibilityState === 'visible') void start(); };
	addEventListener('online', resume);
	document.addEventListener('visibilitychange', resume);
	void start();
	return () => { clearTimeout(timer); subscription.unsubscribe(); removeEventListener('online', resume); document.removeEventListener('visibilitychange', resume); };
}
