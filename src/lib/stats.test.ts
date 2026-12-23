import { expect, test } from 'vitest';
import { sleepMinutes } from './stats.ts';

test('sleep crosses midnight and adds naps', () => {
	expect(sleepMinutes([{ start: '23:30', end: '07:00' }])).toBe(450);
	expect(sleepMinutes([{ start: '01:20', end: '08:50' }])).toBe(450);
	expect(sleepMinutes([{ start: '23:00', end: '04:15' }, { start: '13:00', end: '14:00' }])).toBe(375);
	expect(sleepMinutes([])).toBe(0);
});
