import { daysOf, weekOf } from './dates.ts';
import type { Goal } from './db.ts';
import { entries } from './store.svelte.ts';
import { t } from './text.ts';

/** The most a goal can ask for. A month has at least 28 days. */
export const MOST = { week: 7, month: 28 };

export const often = ({ times, period }: Pick<Goal, 'times' | 'period'>) =>
	period === 'week'
		? t(times === 1 ? 'once a week' : times === 2 ? 'twice a week' : '{n} times a week', { n: times })
		: t(times === 1 ? 'once a month' : times === 2 ? 'twice a month' : '{n} times a month', { n: times });

/** On how many days the icon was logged, in the week or month that `date` is in. */
export const progress = ({ id, period }: Goal, date: string, weekStart: 0 | 1) =>
	(period === 'week' ? weekOf(date, weekStart) : daysOf(date.slice(0, 7))).filter((day) => entries.get(day)?.icons.includes(id)).length;
