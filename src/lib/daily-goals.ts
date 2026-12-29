import { addDays } from './dates.ts';
import type { Block, DailyGoal, Entry } from './db.ts';
import { saveBlocks, saveEntry, store } from './store.svelte.ts';

const on = (date: string) => (goal: DailyGoal) => goal.from <= date && (!goal.until || date < goal.until);

export const scheduled = (block: Block, date: string) =>
	(block.tasks ?? []).filter(on(date));

export const due = (block: Block, date: string, time: string, done: string[]) =>
	block.hidden ? [] : scheduled(block, date).filter((goal) => goal.reminder && goal.reminder <= time && !done.includes(goal.id));

export function toggleGoal(date: string, id: string) {
	return saveEntry(date, (entry) => {
		const done = entry.dailyGoals ?? [];
		const next = done.includes(id) ? done.filter((key) => key !== id) : [...done, id];
		if (next.length) entry.dailyGoals = next;
		else delete entry.dailyGoals;
	});
}

/** Joins the versions of each goal from two devices, without two on one day. A change on either device counts: a version ends where any other
 * begins or ends. Of two that begin on the same day, mine stays. A check in `days` always keeps a version to show it with. */
export function mergeVersions(mine: DailyGoal[], theirs: DailyGoal[], days: Pick<Entry, 'date' | 'dailyGoals'>[]) {
	const all = [...mine, ...theirs];
	return [...new Set(all.map(({ id }) => id))].flatMap((id) => {
		const versions = all.filter((goal) => goal.id === id);
		const changes = versions.flatMap(({ from, until }) => (until ? [from, until] : [from])).sort();
		const merged = versions.filter((goal, i) => versions.findIndex(({ from }) => from === goal.from) === i)
			.map((goal) => ({ ...goal, until: changes.find((date) => date > goal.from) }));
		for (const { date, dailyGoals } of days) {
			if (!dailyGoals?.includes(id) || merged.some(on(date))) continue;
			const shown = versions.find(on(date));
			if (shown) merged.push({ ...shown, from: date, until: addDays(date, 1) });
		}
		return merged.sort((a, b) => (a.from < b.from ? -1 : 1));
	});
}

// Versions share an id so today's check survives a rename.
export function changeGoal(date: string, id: string, details?: Pick<DailyGoal, 'name' | 'emoji' | 'reminder'> & { daily: boolean }) {
	if (date !== store.today || store.restoring || store.reloadRequired) return;
	const next = store.blocks.map((block) => {
		if (block.kind !== 'dailyGoals') return block;
		const tasks = (block.tasks ?? []).flatMap((goal) => {
			if (goal.id !== id || (goal.until && goal.until <= date)) return [goal];
			return goal.from < date ? [{ ...goal, until: date }] : [];
		});
		if (details) {
			const { daily, ...fields } = details;
			tasks.push({ id, from: date, ...fields, ...(!daily && { until: addDays(date, 1), once: true as const }) });
		}
		return { ...block, tasks };
	});
	return saveBlocks(next);
}
