import type { Entry, Med } from './db.ts';
import { entries, saveEntry, store } from './store.svelte.ts';
import { t } from './text.ts';

export const currentOn = (med: Med, date: string) =>
	(!med.from || med.from <= date) && (!med.until || date < med.until) && !med.pauses?.some((pause) => pause.from <= date && date < pause.until);

/** '300 mg · 3 a day'. The dose is free text and may be empty. */
export const plan = (dose: string, perDay: number) => (dose ? `${dose} · ` : '') + (perDay ? t('{n} a day', { n: perDay }) : t('as needed'));

/** The first tap on a day also writes down the other scheduled medications with 0 taken, so a skipped one counts as missed. */
export function logMed(date: string, med: Med, taken: number, slots?: string) {
	return saveEntry(date, (entry) => {
		const meds: NonNullable<Entry['meds']> = (entry.meds ??= Object.fromEntries(
			store.meds
				.filter((m) => m.perDay && currentOn(m, date))
				.map((m) => [m.id, { dose: m.dose, taken: 0, of: m.perDay }])
		));
		meds[med.id] = { ...(meds[med.id] ?? { dose: med.dose, of: med.perDay }), taken };
		// Only up to four doses have slots. A day from a backup can have more, and keeps a count.
		if (slots && meds[med.id].of <= 4) meds[med.id].slots = slots;
		else delete meds[med.id].slots;
		// Zero as-needed doses is the same as not logged.
		if (!taken && !meds[med.id].of) delete meds[med.id];
		if (!Object.keys(meds).length) delete entry.meds;
	});
}

// Older days have a count only. Scheduled slots distinguish a skipped or late dose from a taken one.
export function doseSlots(row: { slots?: string; taken: number; of: number }) {
	if (row.slots?.length === row.of && row.slots.split('t').length - 1 === row.taken) return row.slots;
	return 't'.repeat(Math.min(row.taken, row.of)).padEnd(row.of, '-');
}

export function markDose(date: string, med: Med, slot: number, status: 't' | 's' | '-') {
	const row = entries.get(date)?.meds?.[med.id] ?? { taken: 0, of: med.perDay };
	if (!Number.isInteger(slot) || slot < 0 || slot >= row.of) return false;
	const slots = doseSlots(row).split('');
	slots[slot] = status;
	return logMed(date, med, slots.filter(s => s === 't').length, slots.join(''));
}

const same = (dose: string) => dose.replace(/\s/g, '').toLowerCase(); // '300mg' and '300 mg'

/** The days on which a medication was logged with another dose or count than the time before, which can be earlier than `days`. Writing down a dose that was missing is no change. */
export function doseChanges(id: string, days: Entry[], all: Iterable<Entry>) {
	let last: { dose: string; of: number } | undefined;
	let [counted, dosed] = ['', '']; // the latest day before these, and the latest one with a dose
	for (const { date, meds } of all) {
		const then = meds?.[id];
		if (!then || !(date < days[0]?.date)) continue;
		last ??= { dose: '', of: 0 };
		if (date > counted) [counted, last.of] = [date, then.of];
		if (then.dose && date > dosed) [dosed, last.dose] = [date, then.dose];
	}
	return days.filter((day) => {
		const now = day.meds?.[id];
		if (!now) return false;
		const before = last;
		last = { dose: now.dose || (before?.dose ?? ''), of: now.of };
		return before && (before.of !== now.of || (before.dose && now.dose && same(before.dose) !== same(now.dose)));
	}).map(({ date }) => date);
}

/** Adds up a logged day. Only scheduled doses can be missed, so the ones taken as needed are counted apart. */
export function doses(meds: NonNullable<Entry['meds']>) {
	const total = { taken: 0, of: 0, asNeeded: 0 };
	for (const { taken, of } of Object.values(meds)) {
		if (of) total.taken += taken;
		else total.asNeeded += taken;
		total.of += of;
	}
	return total;
}
