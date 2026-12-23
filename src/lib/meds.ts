import type { Entry, Med } from './db.ts';
import { saveEntry, store } from './store.svelte.ts';
import { t } from './text.ts';

export const currentOn = (med: Med, date: string) =>
	(!med.from || med.from <= date) && (!med.until || date < med.until) && !med.pauses?.some((pause) => pause.from <= date && date < pause.until);

/** '300 mg · 3 a day'. The dose is free text and may be empty. */
export const plan = (dose: string, perDay: number) => (dose ? `${dose} · ` : '') + (perDay ? t('{n} a day', { n: perDay }) : t('as needed'));

/** The first tap on a day also writes down the other scheduled medications with 0 taken, so a skipped one counts as missed. */
export function logMed(date: string, med: Med, taken: number) {
	return saveEntry(date, (entry) => {
		const meds = (entry.meds ??= Object.fromEntries(
			store.meds
				.filter((m) => m.perDay && currentOn(m, date))
				.map((m) => [m.id, { dose: m.dose, taken: 0, of: m.perDay }])
		));
		meds[med.id] = { ...(meds[med.id] ?? { dose: med.dose, of: med.perDay }), taken };
		// Nobody misses a dose that is taken only when needed, so 0 of those is the same as not logged.
		if (!taken && !meds[med.id].of) delete meds[med.id];
		if (!Object.keys(meds).length) delete entry.meds;
	});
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
