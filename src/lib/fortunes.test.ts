import { expect, test } from 'vitest';
import { toKey } from './dates.ts';
import { FORTUNES, fortuneOf } from './fortunes.ts';

test('every line comes once before the first comes back', () => {
	const lines = Array.from({ length: FORTUNES.length + 1 }, (_, i) => fortuneOf(toKey(new Date(2026, 11, 22 + i))));
	expect(new Set(lines.slice(0, -1)).size).toBe(FORTUNES.length);
	expect(lines.at(-1)).toBe(lines[0]);
});
