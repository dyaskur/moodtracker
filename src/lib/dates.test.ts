import { expect, test } from 'vitest';
import { daysBetween, daysOf, split, ticks } from './dates.ts';

test('a range has every day once, also over a new year and a leap day', () => {
	expect(daysBetween('2027-12-30', '2028-01-02')).toEqual(['2027-12-30', '2027-12-31', '2028-01-01', '2028-01-02']);
	expect(daysBetween('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
	expect(daysBetween('2026-12-23', '2026-12-23')).toEqual(['2026-12-23']);
});

test('more than a month is cut into even parts that lose no day', () => {
	const lengths = (n: number) => {
		const days = daysBetween('2026-01-01', '2026-12-31').slice(0, n);
		expect(split(days).flat()).toEqual(days);
		return split(days).map((part) => part.length);
	};
	expect(lengths(31)).toEqual([31]);
	expect(lengths(32)).toEqual([16, 16]);
	expect(lengths(90)).toEqual([30, 30, 30]);
	expect(lengths(100)).toEqual([25, 25, 25, 25]);
});

test('labels name the month only when the days lie in two', () => {
	const labels = (days: string[]) => ticks(days, 5).filter(Boolean);
	expect(labels(daysOf('2026-12'))).toEqual(['1', '6', '11', '16', '21', '26', '31']);
	expect(labels(daysBetween('2026-11-24', '2026-12-23'))).toEqual(['Nov 24', 'Dec 1', '8', '15', '22']);
});
