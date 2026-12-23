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
