import 'fake-indexeddb/auto';
import { beforeEach, expect, test, vi } from 'vitest';
import { makeBackup, readBackup, restore, type SavedSettings } from './backup.ts';
import { db, type Entry, type Med } from './db.ts';
import { addPhoto } from './photos.ts';
import { deleteEntry, entries, load, plan, savePlan, saveBlocks, saveEntry, saveGoals, saveMeds, store } from './store.svelte.ts';

const settings: SavedSettings = { theme: 'dark', beans: 'sky', weekStart: 1, conditions: ['PTSD'], scales: ['anxious'] };
const jpeg = (size: number) => Uint8Array.from({ length: size }, (_, i) => (i * 7) % 256).buffer;
const day = (date: string, updatedAt: number, fields: Partial<Entry>): Entry => ({ date, scales: {}, icons: [], note: '', photos: [], updatedAt, ...fields });
const everything = async () => JSON.stringify(await Promise.all(db.tables.filter(({ name }) => name !== 'meta').map((table) => table.toArray().then((rows) => rows.map((row) => (row.jpeg ? { ...row, jpeg: row.jpeg.byteLength } : row))))));

beforeEach(async () => {
	await db.delete();
	await db.open();
	await db.entries.bulkAdd([
		day('2026-12-01', 100, { mood: 4, scales: { elevated: 1, depressed: 2 }, mixed: true, sleep: [], steps: 0, title: 'A title', tags: ['work'], note: 'line one\nline two "quoted" 🫘', photos: ['p1'] }),
		day('2026-12-02', 100, { scales: { anxious: 0, energy: 2 }, sleep: [{ minutes: 450 }], icons: ['mine.tea'], exercise: [{ name: 'Yoga', minutes: 30 }], photos: ['p2'], meds: { m1: { dose: '5 mg', taken: 1, of: 2 } } })
	]);
	await db.photos.bulkAdd([{ id: 'p1', jpeg: jpeg(100_001) }, { id: 'p2', jpeg: jpeg(3) }]); // longer than one piece of the encoder, and no multiple of 3
	await load();
	await saveBlocks([{ id: 'mine', name: 'Mine', kind: 'icons', order: 0, icons: [{ id: 'mine.tea', label: 'tea', image: 'herb' }] }, ...store.blocks.map((b) => (b.id === 'scales' ? { ...b, rows: [{ id: 'elevated', name: 'High' }, { id: 'energy', name: 'Energy', colour: 'teal' as const }] } : b))]);
	await saveMeds([{ id: 'm1', name: 'Lithium', dose: '5 mg', perDay: 2, order: 0 }]);
	await saveGoals([{ id: 'mine.tea', times: 28, period: 'month', order: 0 }]);
	await savePlan('grounding', 'Walk outside 🪴');
});

test('a backup brings everything to an empty device', async () => {
	const before = await everything();
	const file = await makeBackup({ ...settings, pin: '1234' } as SavedSettings);
	expect(await file.text()).not.toContain('1234');
	expect(JSON.parse(await file.text()).photos.length).toBe(2); // also readable for other programs

	await db.delete();
	await db.open();
	await load();
	expect(entries.size).toBe(0);
	const backup = await readBackup(file);
	expect(backup.settings).toEqual(settings);
	await restore(backup, 'replace');
	const first = entries.get('2026-12-01')!.photos[0];
	const second = entries.get('2026-12-02')!.photos[0];
	expect(first).not.toBe('p1'); // unknown imported IDs cannot reuse immutable remote photo identities
	expect(second).not.toBe('p2');
	const restored = JSON.parse(await everything());
	const expected = JSON.parse(before.replaceAll('"p1"', JSON.stringify(first)).replaceAll('"p2"', JSON.stringify(second)));
	// Generated IDs can change the photo table's primary-key order.
	restored[3].sort((a: { jpeg: number }, b: { jpeg: number }) => a.jpeg - b.jpeg);
	expected[3].sort((a: { jpeg: number }, b: { jpeg: number }) => a.jpeg - b.jpeg);
	expect(restored).toEqual(expected);
	expect(new Uint8Array((await db.photos.get(first))!.jpeg)).toEqual(new Uint8Array(jpeg(100_001)));
	expect(new Uint8Array((await db.photos.get(second))!.jpeg)).toEqual(new Uint8Array(jpeg(3)));
	expect(store.icons.get('mine.tea')?.label).toBe('tea');
});

test('replacing removes what the backup does not have', async () => {
	const file = await makeBackup(settings);
	await db.photos.add({ id: 'later', jpeg: jpeg(9) });
	await saveEntry('2026-12-03', (e) => { e.mood = 1; e.photos = ['later']; });
	await restore(await readBackup(file), 'replace');
	expect([...entries.keys()]).toEqual(['2026-12-01', '2026-12-02']);
	expect(await db.photos.toCollection().primaryKeys()).toEqual(['p1', 'p2']);
});

test('merging keeps the newer version of each day, its photos, and icons from both sides', async () => {
	const file = await makeBackup(settings);
	// Here: the 1st was changed later, the 2nd is an older version, and the 3rd is only here.
	await db.photos.bulkAdd([{ id: 'new', jpeg: jpeg(5) }, { id: 'old', jpeg: jpeg(5) }]);
	await db.photos.bulkDelete(['p1', 'p2']);
	await db.entries.bulkPut([day('2026-12-01', 200, { mood: 1, photos: ['new'] }), day('2026-12-02', 50, { mood: 2, photos: ['old'] }), day('2026-12-03', 10, { mood: 3 })]);
	await load();
	await saveBlocks(store.blocks.filter(({ id }) => id !== 'mine').map((b) => (b.id === 'weather' ? { ...b, name: 'Sky', icons: b.icons.slice(1) } : b.id === 'scales' ? { ...b, rows: [{ id: 'pain', name: 'Pain', colour: 'pink' as const }] } : b)));
	await saveMeds([{ id: 'm2', name: 'Other', dose: '', perDay: 1, order: 0 }]);
	await saveGoals([]);

	await restore(await readBackup(file), 'merge');
	expect([...entries.values()].map(({ date, mood, updatedAt }) => [date, mood, updatedAt])).toEqual([['2026-12-01', 1, 200], ['2026-12-02', undefined, 100], ['2026-12-03', 3, 10]]);
	const imported = entries.get('2026-12-02')!.photos[0];
	expect(await db.photos.count()).toBe(2);
	expect(entries.get('2026-12-01')!.photos).toEqual(['new']);
	expect(new Uint8Array((await db.photos.get(imported))!.jpeg)).toEqual(new Uint8Array(jpeg(3)));
	const weather = store.blocks.find(({ id }) => id === 'weather')!;
	expect(store.scales.map(({ name }) => name)).toEqual(['Elevated', 'Depressed', 'Irritable', 'Anxious', 'Pain', 'Energy']); // our own names stay as they are here
	expect(weather.name).toBe('Sky');
	expect(weather.icons.filter(({ id }) => id === 'weather.sunny').length).toBe(1);
	expect(store.blocks.at(-1)?.id).toBe('mine');
	expect(store.blocks[0].id).toBe('goals');
	expect(store.meds.map(({ id }) => id)).toEqual(['m2', 'm1']);
	expect(store.goals.length).toBe(1);
	const ids = store.blocks.flatMap((b) => b.icons.map(({ id }) => id));
	expect(new Set(ids).size).toBe(ids.length);
});

test('merging repairs missing photos on retained days without replacing known local bytes', async () => {
	const backup = await readBackup(await makeBackup(settings));
	await db.photos.delete('p1');
	await db.photos.put({ id: 'p2', jpeg: jpeg(17) });
	await restore(backup, 'merge'); // equal timestamps retain the local days
	const imported = entries.get('2026-12-01')!.photos[0];
	expect(imported).not.toBe('p1');
	expect(new Uint8Array((await db.photos.get(imported))!.jpeg)).toEqual(new Uint8Array(jpeg(100_001)));
	expect(entries.get('2026-12-02')!.photos).toEqual(['p2']);
	expect(new Uint8Array((await db.photos.get('p2'))!.jpeg)).toEqual(new Uint8Array(jpeg(17)));
});

test('merging blocks from before an update keeps the new ones in their place', async () => {
	const backup = await readBackup(await makeBackup(settings));
	await db.blocks.where('id').anyOf('goals', 'exercise', 'steps').delete();
	await load();
	const before = store.blocks.map(({ id }) => id);
	await restore(backup, 'merge');
	expect(store.blocks.map(({ id }) => id)).toEqual(before);
});

test('merging takes over that a medication was stopped or started again on the other device', async () => {
	const lithium = { id: 'm1', name: 'Lithium', dose: '5 mg', perDay: 2, order: 0 };
	const stopped = { ...lithium, until: '2026-12-10' };
	const again = { ...lithium, pauses: [{ from: '2026-12-10', until: '2026-12-15' }] };
	const merged = async (mine: Med, theirs: Med) => {
		await saveMeds([theirs]);
		const backup = await readBackup(await makeBackup(settings));
		await saveMeds([{ ...mine, dose: '10 mg' }]);
		await restore(backup, 'merge');
		const { dose, until, pauses } = store.meds[0];
		expect([store.meds.length, dose]).toEqual([1, '10 mg']);
		return { until, pauses };
	};
	expect(await merged(lithium, stopped)).toEqual({ until: '2026-12-10', pauses: undefined });
	expect(await merged(stopped, lithium)).toEqual({ until: '2026-12-10', pauses: undefined });
	expect(await merged(again, stopped)).toEqual({ until: undefined, pauses: again.pauses }); // the file is the older one
	expect(await merged(stopped, again)).toEqual({ until: undefined, pauses: again.pauses });
	expect(await merged({ ...again, until: '2026-12-20' }, stopped)).toEqual({ until: '2026-12-20', pauses: again.pauses });
	expect(await merged({ ...stopped, pauses: [{ from: '2026-12-10', until: '2026-12-10' }] }, { ...stopped, pauses: [{ from: '2026-12-10', until: '2026-12-10' }] })).toMatchObject({ until: '2026-12-10' }); // stopped twice on one day
});

test('a backup that could not be restored is never made', async () => {
	await saveMeds([{ id: 'm1', name: 'Lithium', dose: '', perDay: 1, from: '0026-01-12', order: 0 }]); // saved before the field refused such a year
	expect((await readBackup(await makeBackup(settings))).meds[0].from).toBe('0026-01-12');
	await saveMeds([{ id: 'm1', name: 'Lithium', dose: '', perDay: 9, order: 0 }]);
	await expect(makeBackup(settings)).rejects.toThrow();
});

test('a file with anything wrong in it is refused', async () => {
	const good = await (await makeBackup(settings)).text();
	const broken = {
		'cut off in a photo': good.slice(0, 60_000),
		'cut off between photos': good.slice(0, good.lastIndexOf(',\n')),
		'without its last line': good.slice(0, good.lastIndexOf(']}')),
		'an impossible date': good.replace('"date":"2026-12-01"', '"date":"2026-02-30"'),
		'an unknown mood': good.replace('"mood":4', '"mood":6'),
		'a bad time': good.replace('"sleep":[]', '"sleep":[{"start":"25:00","end":"07:00"}]'),
		'an unknown theme': good.replace('"beans":"sky"', '"beans":"sea"'),
		'a goal out of reach': good.replace('"period":"month"', '"period":"week"'),
		'a photo without its id': good.replace('{"id":"p1","jpeg"', '{"jpeg"'),
		'a photo that is no base64': good.replace('"jpeg":"', '"jpeg":"!'),
		'a tag that is no text': good.replace('"tags":["work"]', '"tags":[1]'),
		'a mixed day that is no yes': good.replace('"mixed":true', '"mixed":"no"'),
		'the same tag twice': good.replace('"tags":["work"]', '"tags":["work","work"]'),
		'sleep of no length': good.replace('{"minutes":450}', '{"minutes":0}'),
		'sleep of a whole day, which has no bedtime': good.replace('{"minutes":450}', '{"minutes":1440}'),
		'sleep that is hours and times at once': good.replace('{"minutes":450}', '{"minutes":450,"start":null}'),
		'sleep with hours next to times': good.replace('{"minutes":450}', '{"minutes":450},{"start":"23:00","end":"07:00"}'),
		'a newer version': good.replace('"version":4', '"version":5'),
		'a plan with a non-text value': good.replace('"value":"Walk outside 🪴"', '"value":10'),
		'a format-4 file without its plan': good.replace(/,"plan":\[[^\n]*?\],"photos"/, ',"photos"'),
		'another file': '{"app":"other"}'
	};
	for (const [what, text] of Object.entries(broken)) {
		expect(text, what).not.toBe(good);
		await expect(readBackup(new Blob([text])), what).rejects.toThrow(what === 'another file' ? "isn't a Moodtracker" : what === 'a newer version' ? 'newer version' : 'damaged');
	}
	expect((await readBackup(new Blob([good]))).entries.length).toBe(2);
	for (const old of [1, 2, 3]) expect((await readBackup(new Blob([good.replace('"version":4', `"version":${old}`)]))).entries.length).toBe(2); // files from before stay good
	const withPin = good.replace('"settings":{', '"settings":{"pin":"",');
	expect(withPin).not.toBe(good);
	expect((await readBackup(new Blob([withPin]))).settings).toEqual(settings);
});

test('an older load cannot revert a newer plan edit or export', async () => {
	const days = await db.entries.toArray();
	let release!: (value: Entry[]) => void;
	const delayed = new Promise<Entry[]>((resolve) => { release = resolve; });
	const read = vi.spyOn(db.entries, 'toArray').mockReturnValueOnce(delayed as ReturnType<typeof db.entries.toArray>);
	const planRead = vi.spyOn(db.plan, 'toArray');
	const loading = load();
	await vi.waitFor(() => expect(planRead).toHaveBeenCalled());
	await planRead.mock.results[0].value;
	await savePlan('grounding', 'A newer grounding step');
	release(days);
	await loading;
	read.mockRestore();
	planRead.mockRestore();
	expect(plan.get('grounding')).toBe('A newer grounding step');
	expect((await readBackup(await makeBackup(settings))).plan).toContainEqual({ id: 'grounding', value: 'A newer grounding step' });
});

test('a backup reads the saved plan even if this window has not refreshed', async () => {
	await db.plan.put({ id: 'grounding', value: '' }); // a contact or instruction cleared in another window
	expect((await readBackup(await makeBackup(settings))).plan).toContainEqual({ id: 'grounding', value: '' });
});

test('merging keeps local safety-plan fields, and replacing with an old backup clears the plan', async () => {
	await savePlan('contacts', 'A friend, 12345');
	const backup = await readBackup(await makeBackup(settings));
	await savePlan('contacts', ''); // deliberately removed on this device
	await db.plan.delete('grounding');
	await load();
	await restore(backup, 'merge');
	expect(plan.get('contacts')).toBe('');
	expect(plan.get('grounding')).toBe('Walk outside 🪴');
	// Use the original streaming format, without the plan field, just as old files were written.
	const text = await (await makeBackup(settings)).text();
	const legacy = text.replace(/,"plan":\[[^\n]*?\],"photos"/, ',"photos"').replace('"version":4', '"version":3');
	await restore(await readBackup(new Blob([legacy])), 'replace');
	expect(plan.size).toBe(0);
	expect(await db.plan.count()).toBe(0);
});

test('a photo that gets ready during a restore does not bring the old day back', async () => {
	const backup = await readBackup(await makeBackup(settings));
	await saveEntry('2026-12-01', (e) => { e.note = 'old'; e.photos = []; });
	const restoring = restore(backup, 'replace');
	expect(await addPhoto('2026-12-01', jpeg(3), performance.now())).toContain("couldn't be saved");
	await restoring;
	expect(entries.get('2026-12-01')?.photos).toEqual(['p1']);
	expect((await db.entries.get('2026-12-01'))?.note).toContain('line one');
});

test('a restore that fails halfway changes nothing', async () => {
	const backup = await readBackup(await makeBackup(settings));
	await deleteEntry('2026-12-01');
	const before = await everything();
	const generation = await db.meta.get('restore');
	const put = vi.spyOn(db.goals, 'bulkPut').mockRejectedValueOnce(new Error('full'));
	await expect(restore(backup, 'replace')).rejects.toThrow('full');
	put.mockRestore();
	expect(await everything()).toBe(before);
	expect(await db.meta.get('restore')).toEqual(generation);
	expect(entries.has('2026-12-01')).toBe(false);
});

test('a committed restore is not reported as rolled back when refreshing the screen fails', async () => {
	const backup = await readBackup(await makeBackup(settings));
	await savePlan('grounding', 'Before replacement');
	const read = vi.spyOn(db.plan, 'toArray').mockRejectedValueOnce(new Error('read unavailable'));
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	expect(await restore(backup, 'replace')).toBe(false); // committed, but the caller must restart the screen
	read.mockRestore();
	log.mockRestore();
	expect((await db.plan.get('grounding'))?.value).toBe('Walk outside 🪴');
	await load();
	expect(plan.get('grounding')).toBe('Walk outside 🪴');
});
