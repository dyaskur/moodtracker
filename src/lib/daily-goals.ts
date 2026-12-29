import { addDays } from './dates.ts';
import type { Block, DailyGoal } from './db.ts';
import { saveBlocks, saveEntry, store } from './store.svelte.ts';

export const scheduled = (block: Block, date: string) =>
	(block.tasks ?? []).filter((goal) => goal.from <= date && (!goal.until || date < goal.until));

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
			tasks.push({ id, from: date, ...fields, until: daily ? undefined : addDays(date, 1) });
		}
		return { ...block, tasks };
	});
	return saveBlocks(next);
}
