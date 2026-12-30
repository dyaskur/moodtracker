import { scheduled } from './daily-goals.ts';
import { fromKey, toKey } from './dates.ts';
import type { Mood } from './db.ts';
import { settings } from './settings.svelte.ts';
import { entries, saveEntry, store } from './store.svelte.ts';
import { showsMood } from './widget.ts';

function goals(date: string) {
	const block = store.blocks.find(b => b.kind === 'dailyGoals');
	return block && !block.hidden ? scheduled(block, date) : [];
}

export function watchState() {
	const channel = settings.wearChannel;
	if (!channel) return { channel: '' };
	const date = store.today;
	const entry = entries.get(date);
	return {
		channel, date, logged: !!entry?.mood, mood: showsMood(settings) ? entry?.mood ?? 0 : 0,
		goals: goals(date).map(({ id, name, emoji }) => ({ id, name, emoji, done: !!entry?.dailyGoals?.includes(id) }))
	};
}

type Action = { channel: string; date: string; at: number } & ({ mood: Mood } | { goal: string; done: boolean });

export function parseAction(payload: string): Action | undefined {
	try {
		const a = JSON.parse(payload);
		if (!a || typeof a.channel !== 'string' || !a.channel || !Number.isSafeInteger(a.at) || a.at <= 0 ||
			typeof a.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.date) || toKey(fromKey(a.date)) !== a.date) return;
		if ('mood' in a ? Number.isInteger(a.mood) && a.mood >= 1 && a.mood <= 5 : typeof a.goal === 'string' && typeof a.done === 'boolean') return a;
	} catch { /* Discard malformed data from obsolete clients. */ }
}

// One timestamp per field prevents delayed deliveries undoing newer watch edits.
// Absolute values also make a retry after a crash between save and acknowledgement harmless.
export async function importAction(a: Action) {
	if (store.restoring || store.reloadRequired || store.saveFailed) return false;
	if (a.channel !== settings.wearChannel) return true;
	if (!('mood' in a) && !goals(a.date).some(g => g.id === a.goal)) return true;
	const key = 'wear:' + JSON.stringify([a.channel, a.date, 'mood' in a ? null : a.goal]);
	if (Number(localStorage.getItem(key)) >= a.at) return true;
	const saved = await saveEntry(a.date, entry => {
		if ('mood' in a) entry.mood = a.mood;
		else {
			const done = new Set(entry.dailyGoals);
			if (a.done) done.add(a.goal);
			else done.delete(a.goal);
			if (done.size) entry.dailyGoals = [...done];
			else delete entry.dailyGoals;
		}
	});
	if (saved) localStorage.setItem(key, String(a.at));
	return saved;
}
