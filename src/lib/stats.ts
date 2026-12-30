import type { Entry, Period, Sleep } from './db.ts';
import { addDays } from './dates.ts';
import { t } from './text.ts';

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** A period that ends earlier than it starts crossed midnight. */
export const sleepMinutes = (sleep: Sleep[]) =>
	sleep.reduce((sum, part) => sum + ('minutes' in part ? part.minutes : (minutes(part.end) - minutes(part.start) + 1440) % 1440), 0);

/** The parts of a day's sleep with a bedtime and a wake-up time. */
export const periodsOf = (sleep: Sleep[]) => sleep.filter((part) => 'start' in part);

/** The bedtime for a wake-up time and a length. */
export function bedtime(end: string, length: number) {
	const start = (minutes(end) - length + 1440) % 1440;
	return `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`;
}

/** '7h 30m', '7h' or '45m' */
export const duration = (total: number) =>
	[total >= 60 && t('{n}h', { n: Math.floor(total / 60) }), (total % 60 || !total) && t('{n}m', { n: total % 60 })].filter(Boolean).join(' ');

export const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

/** Whether a high and a low came at the same time. An older app can take one of them back and leave the mark. */
export const isMixed = ({ mixed, scales }: Entry) => !!(mixed && scales.elevated && scales.depressed);

/** How many of the days have each icon, most frequent first. */
export function topIcons(days: { icons: string[] }[]) {
	const counts = new Map<string, number>();
	for (const id of days.flatMap((day) => day.icons)) counts.set(id, (counts.get(id) ?? 0) + 1);
	return [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
}

/** Whole percentages that add up to 100: every share is rounded down, and the points that are left go to the largest remainders. */
export function percentages(counts: number[]) {
	const total = counts.reduce((sum, n) => sum + n, 0);
	if (!total) return counts.map(() => 0);
	const shares = counts.map((n) => Math.floor((n * 100) / total));
	const left = 100 - shares.reduce((sum, n) => sum + n, 0);
	const byRemainder = counts.map((n, i) => ({ i, rest: (n * 100) % total })).sort((a, b) => b.rest - a.rest);
	for (const { i } of byRemainder.slice(0, left)) shares[i]++;
	return shares;
}

/** Icons whose days had a better or a worse mood than the average rated day. Icons with fewer than 3 rated days say too little, and so does a difference under 0.1. */
export function bestAndWorst(days: { mood?: number; icons: string[] }[]) {
	const rated = days.flatMap(({ mood, icons }) => (mood ? { mood, icons } : []));
	const overall = average(rated.map((day) => day.mood));
	const icons = topIcons(rated)
		.filter(({ count }) => count >= 3)
		.map(({ id }) => ({ id, average: average(rated.filter((day) => day.icons.includes(id)).map((day) => day.mood)) }));
	return {
		best: icons.filter((icon) => icon.average - overall >= 0.1).sort((a, b) => b.average - a.average).slice(0, 3),
		worst: icons.filter((icon) => overall - icon.average >= 0.1).sort((a, b) => a.average - b.average).slice(0, 3)
	};
}

/** The usual time of day. Times lie on a circle: 23:00 and 01:00 give midnight, not noon. */
export function averageTime(times: string[]) {
	const angles = times.map((time) => (minutes(time) * Math.PI) / 720);
	const middle = Math.atan2(average(angles.map(Math.sin)), average(angles.map(Math.cos)));
	const total = Math.round((middle * 720) / Math.PI + 1440) % 1440;
	return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** A nap starts between 9 AM and 6 PM and takes less than 3 hours. Two hours of sleep at 3 AM are a short night. */
const isNap = (period: Period) => period.start >= '09:00' && period.start < '18:00' && sleepMinutes([period]) < 180;

/** The night of a day is its longest period. A day with only naps has none, and neither has one with only the hours. */
export const night = (sleep: Sleep[]) =>
	periodsOf(sleep).filter((period) => !isNap(period)).reduce<Period | undefined>((longest, period) => (longest && sleepMinutes([longest]) >= sleepMinutes([period]) ? longest : period), undefined);

/** Where a period lies on a day that runs from 6 PM to 6 PM, in minutes. One that is still going at 6 PM continues at the start. */
export function sleepSpans(period: Period) {
	const from = (minutes(period.start) - 1080 + 1440) % 1440;
	const to = from + sleepMinutes([period]);
	return to > 1440 ? [{ from, to: 1440 }, { from: 0, to: to - 1440 }] : [{ from, to }];
}

/** How many days in a row were logged up to now, and the most ever. Today only counts once it is logged, and until then it breaks nothing. */
export function streaks(logged: string[], today: string) {
	let row = 0, longest = 0, last = '';
	for (const day of logged.filter((day) => day <= today).sort()) {
		row = last && addDays(last, 1) === day ? row + 1 : 1;
		longest = Math.max(longest, row);
		last = day;
	}
	return { current: last && addDays(last, 1) >= today ? row : 0, longest };
}

/** How the rated days with an icon went: how many had each mood from 5 to 1, their average, and how far that is from the average of all rated days. */
export function moodsWith(days: { mood?: number; icons: string[] }[], id: string) {
	const rated = days.flatMap(({ mood, icons }) => (mood ? { mood, icons } : []));
	const moods = rated.filter(({ icons }) => icons.includes(id)).map(({ mood }) => mood);
	return {
		counts: [5, 4, 3, 2, 1].map((mood) => moods.filter((m) => m === mood).length),
		average: average(moods),
		difference: average(moods) - average(rated.map(({ mood }) => mood))
	};
}
