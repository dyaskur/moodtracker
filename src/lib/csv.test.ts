import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { toCsv } from './csv.ts';
import type { Entry } from './db.ts';
import { seedBlocks } from './seed.ts';

test('one row per day, where empty means not logged and 0 is an answer', () => {
	const days: Entry[] = [
		{ date: '2026-12-02', scales: { elevated: 1, depressed: 3, energy: 2 }, mixed: true, sleep: [{ minutes: 450 }], icons: [], title: 'Bad, really', tags: ['night', 'work'], note: '- slept, "badly"\nagain', photos: [], updatedAt: 0 },
		{
			date: '2026-12-01', mood: 4, scales: { elevated: 0, depressed: 2, anxious: 3 }, mixed: true, // left by an older app, which took the high back
			 sleep: [{ start: '23:30', end: '06:15' }], steps: 0, exercise: [{ name: 'Yoga', minutes: 30 }, { name: 'Walking', minutes: 15 }],
			meds: { a: { dose: '', taken: 2, of: 3 }, b: { dose: '', taken: 1, of: 0 } }, icons: ['weather.sunny', 'symptoms.brain-fog', 'symptoms.crying'], note: '', photos: [], updatedAt: 0
		}
	];
	const scales = [{ id: 'elevated', name: 'Elevated' }, { id: 'anxious', name: 'Anxious' }, { id: 'energy', name: 'Energy, mine' }];
	expect(toCsv(days, seedBlocks, scales).slice(1).split('\r\n')).toEqual([
		'Date,Mood (1-5),Elevated (0-3),Anxious (0-3),"Energy, mine (0-3)",Mixed (1 = yes),Hours of sleep,Doses taken,Doses planned,Doses as needed,Exercise (min),Steps,Symptoms,Other icons,Title,Note,Tags',
		'2026-12-01,4,0,3,,,6.75,2,3,1,45,0,crying; brain fog,sunny,,,',
		'2026-12-02,,1,,2,1,7.5,,,,,,,,"Bad, really","\'- slept, ""badly""\nagain",night; work',
		''
	]);
});
