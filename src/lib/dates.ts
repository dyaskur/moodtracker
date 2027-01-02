import { locale, t } from './text.ts';

const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key: string) => {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d);
};

/** Every day of a month such as '2026-12'. */
export const daysOf = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${pad(i + 1)}`);
};
/** The seven days of the week a day is in. The week starts on Sunday (0) or Monday (1). */
export const weekOf = (key: string, weekStart: 0 | 1) => {
	const day = fromKey(key);
	const first = day.getDate() - ((day.getDay() - weekStart + 7) % 7);
	return Array.from({ length: 7 }, (_, i) => toKey(new Date(day.getFullYear(), day.getMonth(), first + i)));
};
export const addDays = (key: string, n: number) => {
	const day = fromKey(key);
	return toKey(new Date(day.getFullYear(), day.getMonth(), day.getDate() + n));
};
/** Every day from the first to the last, both included. */
export function daysBetween(first: string, last: string) {
	const days = [];
	for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
	return days;
}
/** Cuts a long list of days into parts of about the same length, because a chart of more than a month has bars too thin to see. */
export function split(days: string[], most = 31) {
	const count = Math.ceil(days.length / most);
	return Array.from({ length: count }, (_, i) => days.slice(Math.round((i * days.length) / count), Math.round(((i + 1) * days.length) / count)));
}
export const dayCount = (n: number) => t(n === 1 ? '{n} day' : '{n} days', { n });

const format = (options: Intl.DateTimeFormatOptions) => (key: string) => fromKey(key).toLocaleDateString(locale(), options);
export const longDate = format({ weekday: 'long', month: 'long', day: 'numeric' }); // Tuesday, December 22
export const fullDate = format({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); // Tuesday, December 22, 2026
export const shortDate = format({ weekday: 'short', month: 'short', day: 'numeric' }); // Tue, Dec 22
export const shortDay = format({ month: 'short', day: 'numeric' }); // Dec 22
export const mediumDate = format({ month: 'short', day: 'numeric', year: 'numeric' }); // Dec 22, 2026
export const monthName = format({ month: 'long', year: 'numeric' }); // December 2026
export const clock = (time: string) => new Date(`2000-01-01T${time}`).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }); // '23:30' becomes 11:30 PM or 23.30
export const weekday = format({ weekday: 'short' }); // Tue
export const dayAndMonth = format({ month: 'long', day: 'numeric' }); // December 22
export const shortMonth = format({ month: 'short' }); // Dec
/** Nov 24 – Dec 23, 2026 */
export const rangeName = (first: string, last: string) => new Intl.DateTimeFormat(locale(), { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(fromKey(first), fromKey(last));

export const inOneMonth = (days: string[]) => days[0].slice(0, 7) === days.at(-1)!.slice(0, 7);
/** What a chart calls its days. Within one month the number says enough. */
export const namesOf = (days: string[]) => days.map((day) => (inOneMonth(days) ? `${Number(day.slice(8))}` : shortDay(day)));
/** What stands below a chart, with '' for the days without a label. When the days lie in two months, the first label of each has its name, and there are fewer of them. */
export function ticks(days: string[], every: number) {
	let month = inOneMonth(days) ? days[0].slice(0, 7) : '';
	return days.map((day, i) => {
		if (i % (inOneMonth(days) ? every : 7)) return '';
		if (day.startsWith(month) && month) return `${Number(day.slice(8))}`;
		month = day.slice(0, 7);
		return shortDay(day);
	});
}
/** Sun to Sat, or Mon to Sun. */
export const weekdays = (weekStart: 0 | 1) => weekOf('2026-02-01', weekStart).map(weekday);
