import type { Block, Entry } from './db.ts';
import { exerciseMinutes } from './exercise.ts';
import { doses } from './meds.ts';
import { isMixed, sleepMinutes } from './stats.ts';
import { t } from './text.ts';

type Scales = { id: string; name: string }[];
const head = (scales: Scales) => [t('Date'), t('Mood (1-5)'), ...scales.map(({ name }) => `${name} (0-3)`), ...(['Mixed (1 = yes)', 'Hours of sleep', 'Doses taken', 'Doses planned', 'Doses as needed', 'Exercise (min)', 'Steps', 'Symptoms', 'Other icons', 'Title', 'Note', 'Tags'] as const).map((name) => t(name))];

/** Quotes what needs it. A text that starts like a formula gets an apostrophe, or a spreadsheet would calculate '- slept badly'. */
function cell(value: string | number | undefined) {
	if (typeof value !== 'string') return value ?? '';
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One row per logged day, oldest first. An empty cell is 'not logged', and 0 is an answer. */
export function toCsv(days: Entry[], blocks: Block[], scales: Scales) {
	const names = (block: Block[], day: Entry) => block.flatMap((b) => b.icons).filter(({ id }) => day.icons.includes(id)).map(({ label }) => label).join('; ');
	const symptoms = blocks.filter(({ id }) => id === 'symptoms');
	const others = blocks.filter(({ id }) => id !== 'symptoms');
	const rows = days.toSorted((a, b) => (a.date < b.date ? -1 : 1)).map((day) => {
		const { taken, of, asNeeded } = doses(day.meds ?? {});
		return [
			day.date,
			day.mood,
			...scales.map(({ id }) => day.scales[id]),
			isMixed(day) ? 1 : undefined,
			day.sleep && Math.round((sleepMinutes(day.sleep) / 60) * 100) / 100,
			...(day.meds ? [taken, of, asNeeded] : [undefined, undefined, undefined]),
			day.exercise && exerciseMinutes(day.exercise),
			day.steps,
			names(symptoms, day),
			names(others, day),
			day.title,
			day.note,
			day.tags?.join('; ')
		];
	});
	return '\uFEFF' + [head(scales), ...rows].map((row) => row.map(cell).join(',') + '\r\n').join(''); // the first character tells Excel that it is UTF-8
}
