import { Capacitor, registerPlugin } from '@capacitor/core';
import { addDays, fromKey, toKey } from './dates.ts';
import { currentOn, doseSlots, markDose } from './meds.ts';
import { settings } from './settings.svelte.ts';
import { entries, store } from './store.svelte.ts';
import { t } from './text.ts';

export const androidAlerts = Capacitor.getPlatform() === 'android';
export interface Access { enabled: boolean; exact: boolean; restricted: boolean; blocked: string[] }
export interface Response { key: string; date: string; med: string; slot: number; decision: string; count: number }
export const Alerts = registerPlugin<{
	status(): Promise<Access>;
	allow(): Promise<Access>;
	open(options: { screen: string }): Promise<void>;
	configure(options: { plan: string }): Promise<void>;
	pending(): Promise<{ actions: Response[] }>;
	ack(options: { key: string }): Promise<void>;
}>('Reminders');

export const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
export const validTimes = (times: string[], count: number) =>
	times.length === count && times.every((time, i) => validTime(time) && (!i || time > times[i - 1]));

/** A dose that a medication no longer has can leave a time behind. */
export const doseTimes = (med: { id: string; perDay: number; joined?: string[] }) => {
	// Times are only on this device, so after another device joined two medications they can still be under the one that went.
	const times = [med.id, ...(med.joined ?? [])].map((id) => settings.notifications.doses[id]).find(Array.isArray);
	return Array.isArray(times) ? times.slice(0, med.perDay) : undefined;
};

interface Rule {
	id: string; kind: string; time: string; body: string; done?: boolean; from?: string; until?: string;
	med?: string; slot?: number; count?: number; weekday?: number;
}

/** Replaces the times of a medication. Without times its reminders are off. */
export function setDoseTimes(med: { id: string; joined?: string[] }, times?: string[]) {
	const { doses } = settings.notifications;
	for (const id of med.joined ?? []) delete doses[id]; // or those would come back
	if (times) doses[med.id] = times;
	else delete doses[med.id];
}

export function reminderPlan() {
	const n = settings.notifications;
	const date = store.today;
	const day = entries.get(date);
	const rules: Rule[] = [];
	if (n.meds) for (const med of store.meds) {
		const times = doseTimes(med);
		if (!med.perDay || med.until || (med.from && med.from.length !== 10) || !times || !validTimes(times, med.perDay)) continue;
		const row = day?.meds?.[med.id];
		times.forEach((time, slot) => {
			const detail = n.details ? [med.name, med.dose].filter(Boolean).join(' · ') + ' · ' : t('Medication {n}', { n: med.order + 1 }) + ' · ';
			rules.push({ id: 'med-' + med.id + '-' + slot, kind: 'meds', time, med: med.id, slot, count: med.perDay,
				from: med.from, done: !currentOn(med, date) || !!row && (row.of !== med.perDay || doseSlots(row)[slot] !== '-'),
				body: detail + t('Dose {n} of {of}', { n: slot + 1, of: med.perDay }) });
		});
	}
	const block = store.blocks.find(b => b.kind === 'dailyGoals');
	if (n.goals && block && !block.hidden) for (const goal of block.tasks ?? []) {
		if (!goal.reminder || !validTime(goal.reminder) || (goal.until && goal.until <= date)) continue;
		rules.push({ id: 'goal-' + goal.id + '-' + goal.from, kind: 'goals', time: goal.reminder,
			from: goal.from, until: goal.until, body: n.details ? goal.emoji + ' ' + goal.name : t('Check your daily goals'),
			done: !!day?.dailyGoals?.includes(goal.id) });
	}
	if (n.mood) rules.push({ id: 'mood', kind: 'mood', time: n.moodTime, body: t('How was your day?'), done: !!day?.mood });
	if (n.journal) rules.push({ id: 'journal', kind: 'journal', time: n.journalTime, body: t('Write a note about today'), done: !!(day?.note.trim() || day?.title?.trim()) });
	if (n.weekly) rules.push({ id: 'weekly', kind: 'weekly', time: n.weeklyTime, weekday: n.weekday, body: t('Open your mood report') });
	// Only dates, never mood values or note contents, leave the journal for the weekly count.
	const days = n.weekly && n.details ? Array.from({ length: 7 }, (_, i) => addDays(date, -i)).filter(d => entries.get(d)?.mood) : [];
	return { date, rules: rules.filter(r => validTime(r.time)), snooze: n.snooze, days, details: n.details,
		labels: { meds: t('Medication reminder'), goals: t('Goal reminder'), mood: t('Mood check-in'), journal: t('Journal reminder'),
			weekly: t('Weekly mood summary'), taken: t('Taken'), skip: t('Skip'), snooze: t('Snooze'),
			summary: t('Mood logged on {n} of the last 7 days', { n: '#' }) } };
}

type Plan = ReturnType<typeof reminderPlan>;
/** While the journal can't be saved: what was switched off or made private since the last plan, and nothing new. */
export function reducedPlan(last: Plan, now: Plan): Plan {
	const wanted = new Map(now.rules.map((rule) => [rule.id, rule]));
	return { ...last, details: last.details && now.details, days: now.details ? last.days : [],
		rules: last.rules.filter((rule) => wanted.has(rule.id)).map((rule) => (now.details ? rule : { ...rule, body: wanted.get(rule.id)!.body })) };
}

// Never increment a daily count on receipt. A repeated phone/watch action addresses the same slot.
export async function applyResponse(action: Response) {
	if (store.restoring || store.reloadRequired || store.saveFailed) return false;
	const { date, slot, decision, count } = action;
	const med = store.meds.find(m => m.id === action.med) ?? store.meds.find(m => m.joined?.includes(action.med));
	if (!med || !/^\d{4}-\d\d-\d\d$/.test(date) || toKey(fromKey(date)) !== date || !currentOn(med, date)
		|| !Number.isInteger(slot) || slot < 0 || slot >= count || !['taken', 'skip'].includes(decision)) return true;
	const row = entries.get(date)?.meds?.[med.id];
	if ((row?.of ?? med.perDay) !== count || (row && doseSlots(row)[slot] !== '-')) return true;
	return markDose(date, med, slot, decision === 'taken' ? 't' : 's');
}
