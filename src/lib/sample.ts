import { toKey } from './dates.ts';
import { db, type Entry, type Level, type Mood } from './db.ts';
import { entries } from './store.svelte.ts';

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(n)));
const clock = (minutes: number) => new Date(2000, 0, 1, 0, minutes).toTimeString().slice(0, 5);

/** For development: fills the days before today with waves of highs and lows, keeps days that exist, then reloads. */
export async function fillSample(days: number) {
	if (!(await db.meds.count()))
		await db.meds.bulkAdd([
			{ id: 'sample-1', name: 'Lithium', dose: '300 mg', perDay: 3, order: 0 },
			{ id: 'sample-2', name: 'Lamotrigine', dose: '100 mg', perDay: 1, order: 1 }
		]);
	const list: Entry[] = [];
	for (let i = 1; i <= days; i++) {
		if (i % 17 === 0) continue; // some days are never logged
		const now = new Date();
		const date = toKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
		const wave = Math.sin(i / 6) * 2.6; // from -2.6, very low, to 2.6, very high
		const feels = wave > 1 ? ['symptoms.racing-thoughts', 'symptoms.little-sleep', 'emotions.excited'] : wave < -1 ? ['symptoms.low-energy', 'symptoms.brain-fog', 'emotions.tired'] : ['hobbies.walk', 'people.friends', 'emotions.calm'];
		list.push({
			date,
			mood: clamp(3 + wave * 0.9, 1, 5) as Mood,
			scales: { elevated: clamp(wave, 0, 3) as Level, depressed: clamp(-wave, 0, 3) as Level, irritable: clamp(wave - 1, 0, 3) as Level, anxious: clamp(Math.abs(wave) - 0.5, 0, 3) as Level },
			sleep: [{ start: '23:30', end: clock(1410 + 450 - wave * 95) }],
			...(i % 3 ? {} : { exercise: [{ name: i % 2 ? 'Walking' : 'Cycling', minutes: 20 + (i % 5) * 10 }] }),
			steps: Math.round(6500 + wave * 1500 + (i % 7) * 200),
			meds: { 'sample-1': { dose: '300 mg', taken: i % 9 === 0 ? 2 : i % 13 === 0 ? 0 : 3, of: 3 }, 'sample-2': { dose: '100 mg', taken: 1, of: 1 } },
			icons: [...feels, i % 2 ? 'self-care.shower' : 'weather.rainy'],
			note: i % 3 ? '' : 'Slow start, but the walk helped.',
			photos: [],
			updatedAt: Date.now()
		});
	}
	await db.entries.bulkPut(list.filter((entry) => !entries.has(entry.date)));
	location.reload();
}
