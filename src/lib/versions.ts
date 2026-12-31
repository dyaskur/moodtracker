import { clock, fullDate, mediumDate } from './dates.ts';
import { MOODS, type Block, type Entry, type Goal, type Med, type PlanField } from './db.ts';
import { exerciseMinutes, stepCount } from './exercise.ts';
import { LEVELS } from './levels.ts';
import { plan } from './meds.ts';
import { seedBlocks } from './seed.ts';
import { duration, isMixed, sleepMinutes } from './stats.ts';
import { store } from './store.svelte.ts';
import { equal, type Data, type Preferences } from './sync-db.ts';
import type { Kind } from './cloud-contract.ts';
import { LANGUAGES, named, t, type Text } from './text.ts';
import { themeOf } from './themes.ts';

const PLAN: Record<PlanField, Text> = {
	warning: 'My early warning signs', grounding: 'What helps me feel grounded', contacts: 'People I can reach out to',
	care: 'My doctor or therapist', safer: 'Making my surroundings safer'
};
const iconName = (id: string) => store.icons.get(id)?.label ?? t('Other');
const lines = (list: string[]) => list.join('\n');
const list = (items: string[]) => items.join(', ');

/** What a record is called, for the person who has to choose between two versions of it. */
export function titleOf(kind: Kind, id: string, ...versions: Data[]) {
	const data = versions.find(Boolean);
	if (kind === 'entries') return fullDate(id);
	if (kind === 'settings') return t('Settings');
	if (kind === 'plan') return `${t('My safety plan')} · ${t(PLAN[id as PlanField])}`;
	if (kind === 'goals') return `${t('Goals')} · ${iconName(id)}`;
	const name = (data as Block | Med | undefined)?.name ?? store.blocks.find((block) => block.id === id)?.name ?? seedBlocks.find((block) => block.id === id)?.name;
	return [t(kind === 'meds' ? 'Medications' : 'Blocks'), name && (kind === 'blocks' ? named(name) : name)].filter(Boolean).join(' · ');
}

function dayRows(day: Entry): [string, string][] {
	const tasks = store.blocks.flatMap((block) => block.tasks ?? []);
	return [
		[t('Mood'), day.mood ? t(MOODS[day.mood]) : ''],
		...store.scales.map(({ id, name }): [string, string] => [name, day.scales[id] === undefined ? '' : t(LEVELS[day.scales[id]])]),
		[t('Mixed'), isMixed(day) ? t('Yes') : ''],
		[t('Sleep'), day.sleep ? (day.sleep.length ? lines([...day.sleep.flatMap((part) => ('start' in part ? [`${clock(part.start)} – ${clock(part.end)}`] : [])), duration(sleepMinutes(day.sleep))]) : t('No sleep')) : ''],
		[t('Medications'), lines(Object.entries(day.meds ?? {}).map(([id, { dose, taken, of }]) =>
			`${store.meds.find((med) => med.id === id)?.name ?? t('Other')}${dose && ` ${dose}`}: ${of ? `${taken}/${of}` : `×${taken}`}`))],
		[t('Exercise'), day.exercise ? lines(day.exercise.map((item) => `${named(item.name)}: ${duration(exerciseMinutes([item]))}`)) : ''],
		[t('Steps'), day.steps === undefined ? '' : stepCount(day.steps)],
		[t('Daily Goals'), list((day.dailyGoals ?? []).map((id) => tasks.find((task) => task.id === id)?.name ?? t('Other')))],
		[t('Icons'), list(day.icons.map(iconName))],
		[t('Title'), day.title ?? ''],
		[t('Note'), day.note],
		[t('Tags'), (day.tags ?? []).map((tag) => `#${tag}`).join(' ')]
	];
}
const blockRows = (block: Block): [string, string][] => [
	[t('Name'), named(block.name)],
	[t('Hidden'), block.hidden ? t('Yes') : t('No')],
	[t('Icons'), list(block.icons.map(({ label, hidden }) => named(label) + (hidden ? ` (${t('Hidden').toLowerCase()})` : '')))],
	[t('Daily Goals'), lines((block.tasks ?? []).map(({ name, emoji, until }) => `${emoji} ${name}${until ? ` (${t('until {date}', { date: mediumDate(until) })})` : ''}`))],
	[t('Highs & lows'), list((block.rows ?? []).map(({ name, hidden }) => name + (hidden ? ` (${t('Hidden').toLowerCase()})` : '')))]
];
const medRows = (med: Med): [string, string][] => [
	[t('Name'), med.name],
	[t('Dose'), plan(med.dose, med.perDay)],
	[t('First day'), med.from ? mediumDate(med.from) : ''],
	[t('Stopped'), lines([...(med.pauses ?? []).map(({ from, until }) => `${mediumDate(from)} – ${mediumDate(until)}`), ...(med.until ? [mediumDate(med.until)] : [])])]
];
const THEME: Record<Preferences['theme'], Text> = { system: 'System', light: 'Light', dark: 'Dark' };
const settingRows = (data: Preferences): [string, string][] => [
	[t('Language'), LANGUAGES[data.language].name],
	[t('Theme'), t(THEME[data.theme])],
	[t('Mood theme'), t(themeOf(data.beans).name)],
	[t('Week starts on'), t(data.weekStart ? 'Monday' : 'Sunday')],
	[t('Conditions'), list(data.conditions.map(named))],
	[t('Highs & lows'), list(store.scales.filter(({ id }) => (data.scales as string[]).includes(id)).map(({ name }) => name))],
	[t('Only enter the hours'), t(data.sleepTimes ? 'No' : 'Yes')],
	[t('Font'), data.noteFont === 'serif' ? 'Serif' : 'Sans']
];

function rowsOf(kind: Kind, data: Data): [string, string][] {
	if (!data) return [];
	if (kind === 'entries') return dayRows(data as Entry);
	if (kind === 'blocks') return blockRows(data as Block);
	if (kind === 'meds') return medRows(data as Med);
	if (kind === 'settings') return settingRows(data as Preferences);
	if (kind === 'goals') return [[t('Goals'), t((data as Goal).period === 'week' ? '{n} times a week' : '{n} times a month', { n: (data as Goal).times })]];
	return [[t('Note'), (data as { value: string }).value]];
}

/** The parts that differ, each with what stands here and in the cloud. A part that is missing is ''. */
export function differences(kind: Kind, mine: Data, theirs: Data) {
	const [here, there] = [rowsOf(kind, mine), rowsOf(kind, theirs)];
	return (here.length ? here : there).map(([label], i) => ({ label, mine: here[i]?.[1] ?? '', theirs: there[i]?.[1] ?? '' }))
		.filter((row) => row.mine.trim() !== row.theirs.trim());
}

const photosOf = (data: Data) => (data as Entry | null)?.photos ?? [];
/** The photos of both versions of a day, if they aren't the same. */
export const photoDifference = (kind: Kind, mine: Data, theirs: Data) =>
	kind === 'entries' && !equal(photosOf(mine), photosOf(theirs)) ? { mine: photosOf(mine), theirs: photosOf(theirs) } : undefined;
