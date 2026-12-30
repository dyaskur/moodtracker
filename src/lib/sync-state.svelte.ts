import type { CloudAccount, Pending } from './sync-db.ts';

/** Only while cloud sync is paid. Sizes are in bytes, `expires` in seconds. */
export interface Billing { plan: 'free' | 'lifetime' | 'premium' | 'unknown'; held: boolean; limit: number; used: number; expires: number | null; launch: boolean }

// Keep transactions in plain sync.ts: Svelte's dev await instrumentation can outlive an IDB transaction.
export const sync = $state({
	account: undefined as CloudAccount | undefined,
	session: undefined as { id: string; email: string; billing?: Billing } | undefined,
	busy: false, error: '', pending: 0, conflicts: [] as Pending[], rejected: [] as Pending[]
});
