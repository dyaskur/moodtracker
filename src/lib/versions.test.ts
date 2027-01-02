import { expect, test } from 'vitest';
import type { Entry } from './db.ts';
import { differences, photoDifference, titleOf } from './versions.ts';

const day = (fields: Partial<Entry>): Entry => ({ date: '2026-12-18', scales: {}, icons: [], note: '', photos: [], updatedAt: 1, ...fields });

test('records have a readable name', () => {
	expect(titleOf('entries', '2026-12-18', null)).toBe('Friday, December 18, 2026');
	expect(titleOf('plan', 'care', null)).toBe('My safety plan · My doctor or therapist');
	expect(titleOf('meds', 'x', null, { id: 'x', name: 'Lithium', dose: '', perDay: 1, order: 0 })).toBe('Medications · Lithium');
	expect(titleOf('blocks', 'hobbies', null, null)).toBe('Blocks · Hobbies');
	expect(titleOf('settings', 'preferences', null)).toBe('Settings');
});

test('only what differs is shown, in words', () => {
	const mine = day({ mood: 4, scales: { anxious: 2, depressed: 0 }, sleep: [{ minutes: 450 }], note: 'Same', updatedAt: 1 });
	const theirs = day({ mood: 2, scales: { anxious: 2 }, sleep: [], note: 'Same', updatedAt: 2 });
	expect(differences('entries', mine, theirs)).toEqual([
		{ label: 'Mood', mine: 'good', theirs: 'bad' },
		{ label: 'Depressed', mine: 'None', theirs: '' },
		{ label: 'Sleep', mine: '7h 30m', theirs: 'No sleep' }
	]);
	expect(differences('entries', mine, { ...mine, updatedAt: 9 })).toEqual([]);
});

test('a deleted version leaves the whole other one to see', () => {
	expect(differences('entries', null, day({ mood: 5, note: 'Text' }))).toEqual([{ label: 'Mood', mine: '', theirs: 'great' }, { label: 'Note', mine: '', theirs: 'Text' }]);
	expect(photoDifference('entries', null, day({ photos: ['a'] }))).toEqual({ mine: [], theirs: ['a'] });
	expect(photoDifference('entries', day({ photos: ['a'] }), day({ photos: ['a'] }))).toBeUndefined();
});
