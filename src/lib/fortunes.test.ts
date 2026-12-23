import { expect, test } from 'vitest';
import { toKey } from './dates.ts';
import { FORTUNES, fortuneOf } from './fortunes.ts';
import { settings } from './settings.svelte.ts';

test.each(['en', 'id'] as const)('every line comes once before the first comes back (%s)', (language) => {
	settings.language = language;
	const lines = Array.from({ length: FORTUNES[language].length + 1 }, (_, i) => fortuneOf(toKey(new Date(2026, 11, 22 + i))));
	expect(new Set(lines.slice(0, -1)).size).toBe(FORTUNES[language].length);
	expect(lines.at(-1)).toBe(lines[0]);
});
