import type { CloudAccount, Pending } from './sync-db.ts';

/** Only while cloud sync is paid. Sizes are in bytes. */
export interface Billing { plan: 'free' | 'lifetime' | 'unknown'; limit: number; used: number; launch: boolean }

// Keep transactions in plain sync.ts: Svelte's dev await instrumentation can outlive an IDB transaction.
export const sync = $state({
	account: undefined as CloudAccount | undefined,
	session: undefined as { id: string; email: string; billing?: Billing } | undefined,
	busy: false, /** Only while changes are being sent. */ progress: undefined as { done: number; total: number } | undefined,
	error: '', pending: 0, conflicts: [] as Pending[], rejected: [] as Pending[]
});
