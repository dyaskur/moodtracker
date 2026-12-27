import type { CloudAccount, Pending } from './sync-db.ts';

// Keep transactions in plain sync.ts: Svelte's dev await instrumentation can outlive an IDB transaction.
export const sync = $state({
	account: undefined as CloudAccount | undefined,
	session: undefined as { id: string; email: string } | undefined,
	busy: false, error: '', pending: 0, conflicts: [] as Pending[], rejected: [] as Pending[]
});
