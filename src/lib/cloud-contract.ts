// Wire contract shared by the Worker and PWA. No browser or database imports.
export const MAX_RECORD = 256 * 1024;
export const KINDS = ['entries', 'blocks', 'meds', 'goals', 'plan', 'settings'] as const;
export type Kind = typeof KINDS[number];
export const preferenceKeys = ['language', 'theme', 'beans', 'weekStart', 'conditions', 'scales', 'sleepTimes', 'noteFont'] as const;
type Check = (v: unknown) => boolean;
const text: Check = (v) => typeof v === 'string';
const whole = (min: number, max: number): Check => (v) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const oneOf = (values: readonly unknown[]): Check => (v) => values.includes(v);
const maybe = (check: Check): Check => (v) => v === undefined || check(v);
const list = (check: Check, min = 0, max = Infinity): Check => (v) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(check);
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const shape = (checks: Record<string, Check>): Check => (v) => object(v) && Object.entries(checks).every(([key, check]) => check(v[key]));
const record = (check: Check): Check => (v) => object(v) && Object.values(v).every(check);
const date: Check = (v) => {
	if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
	const [y, m, d] = v.split('-').map(Number);
	const day = new Date(y, m - 1, d);
	return day.getFullYear() === y && day.getMonth() === m - 1 && day.getDate() === d;
};
const photoId: Check = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const time: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const absent: Check = (v) => v === undefined;
const flag = maybe(oneOf([true, false]));
const uniqueText: Check = (v) => list(text, 1)(v) && new Set(v as string[]).size === (v as string[]).length;
const distinct: Check = (v) => list(text)(v) && new Set(v as string[]).size === (v as string[]).length;
type Version = { id: string; from: string; until?: string };
/** Whether no day has two versions of one daily goal: the checklist can't show an id twice. One version may end on the day the next begins. */
export const separate = (versions: Version[]) => versions.every((a, i) => (!a.until || a.from < a.until)
	&& versions.slice(i + 1).every((b) => a.id !== b.id || (!!a.until && a.until <= b.from) || (!!b.until && b.until <= a.from)));
const order = whole(0, Number.MAX_SAFE_INTEGER);
const checks: Record<Kind, Check> = {
	entries: shape({ date, mood: maybe(whole(1, 5)), scales: record(whole(0, 3)), mixed: maybe(oneOf([true])),
		sleep: maybe((v) => list(shape({ start: time, end: time, minutes: absent }))(v) || list(shape({ minutes: whole(1, 1439), start: absent, end: absent }), 1, 1)(v)),
		dailyGoals: maybe(distinct),
		meds: maybe(record(shape({ dose: text, taken: whole(0, 1000), of: whole(0, 1000), slots: maybe(v => typeof v === 'string' && /^[ts-]{1,4}$/.test(v)) }))),
		exercise: maybe(list(shape({ name: text, minutes: whole(1, 1440) }), 1)), steps: maybe(whole(0, 999_999)),
		icons: list(text), title: maybe(text), note: text, tags: maybe(uniqueText), photos: list(photoId, 0, 3), updatedAt: order }),
	blocks: shape({ id: text, name: text, order, kind: oneOf(['dailyGoals', 'goals', 'scales', 'sleep', 'exercise', 'steps', 'meds', 'icons', 'note', 'photos']),
		hidden: flag, always: flag, collapsed: flag,
		tasks: maybe((v) => list(shape({ id: text, name: text, emoji: text, from: date, until: maybe(date), once: maybe(oneOf([true])), reminder: maybe(time) }))(v) && separate(v as Version[])),
		rows: maybe(list(shape({ id: text, name: text, colour: maybe(oneOf(['teal', 'pink', 'olive', 'brown'])), hidden: flag }))),
		icons: list(shape({ id: text, label: text, image: (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v), hidden: flag })) }),
	meds: shape({ id: text, name: text, order, dose: text, perDay: whole(0, 4),
		from: maybe((v) => typeof v === 'string' && /^\d{4,6}-\d\d-\d\d$/.test(v)), until: maybe(date), pauses: maybe(list(shape({ from: date, until: date }))), joined: maybe(list(text)) }),
	goals: (v) => ['week', 'month'].some((period) => shape({ id: text, order, period: oneOf([period]), times: whole(1, period === 'week' ? 7 : 28) })(v)),
	plan: shape({ id: text, value: text }),
	settings: (v) => shape({ language: oneOf(['en', 'id']), theme: oneOf(['system', 'light', 'dark']), beans: (v) => typeof v === 'string' && /^[a-z]{1,20}$/.test(v), // any name: a version without that theme shows the beans, and its sync goes on
		weekStart: whole(0, 1), conditions: list(oneOf(['Bipolar I', 'Bipolar II', 'Depression', 'PTSD', 'Anxiety'])),
		scales: list(oneOf(['elevated', 'depressed', 'irritable', 'anxious'])), sleepTimes: oneOf([true, false]), noteFont: oneOf(['sans', 'serif']) })(v)
		&& object(v) && Object.keys(v).every((key) => (preferenceKeys as readonly string[]).includes(key))
};

export function validCloudData(kind: string, id: string, data: unknown): boolean {
	if (!(KINDS as readonly string[]).includes(kind)) return false;
	if (kind === 'entries' ? !date(id) : kind === 'settings' ? id !== 'preferences'
		: kind === 'plan' ? !['warning', 'grounding', 'contacts', 'care', 'safer'].includes(id)
		: !(kind === 'goals' ? /^[a-zA-Z0-9_.-]{1,100}$/ : /^[a-zA-Z0-9_-]{1,100}$/).test(id)) return false;
	if (data === null) return true;
	return object(data) && checks[kind as Kind](data) && (kind === 'settings' || data[kind === 'entries' ? 'date' : 'id'] === id);
}
