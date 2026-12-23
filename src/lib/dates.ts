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
export const dayCount = (n: number) => t(n === 1 ? '{n} day' : '{n} days', { n });

const format = (options: Intl.DateTimeFormatOptions) => (key: string) => fromKey(key).toLocaleDateString(locale(), options);
export const longDate = format({ weekday: 'long', month: 'long', day: 'numeric' }); // Tuesday, December 22
export const shortDate = format({ weekday: 'short', month: 'short', day: 'numeric' }); // Tue, Dec 22
export const mediumDate = format({ month: 'short', day: 'numeric', year: 'numeric' }); // Dec 22, 2026
export const monthName = format({ month: 'long', year: 'numeric' }); // December 2026
export const clock = (time: string) => new Date(`2000-01-01T${time}`).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }); // '23:30' becomes 11:30 PM or 23.30
export const weekday = format({ weekday: 'short' }); // Tue
export const dayAndMonth = format({ month: 'long', day: 'numeric' }); // December 22
export const shortMonth = format({ month: 'short' }); // Dec
/** Sun to Sat, or Mon to Sun. */
export const weekdays = (weekStart: 0 | 1) => weekOf('2026-02-01', weekStart).map(weekday);
