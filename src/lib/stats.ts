const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** A period that ends earlier than it starts crossed midnight. */
export const sleepMinutes = (periods: { start: string; end: string }[]) =>
	periods.reduce((sum, { start, end }) => sum + ((minutes(end) - minutes(start) + 1440) % 1440), 0);

/** '7h 30m', '7h' or '45m' */
export const duration = (total: number) =>
	[total >= 60 && `${Math.floor(total / 60)}h`, (total % 60 || !total) && `${total % 60}m`].filter(Boolean).join(' ');

export const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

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
