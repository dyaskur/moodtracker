import 'fake-indexeddb/auto';
import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { makeBackup, readBackup } from './backup.ts';
import { ACTIVITIES } from './exercise.ts';
import { FACELESS, IMAGES, faceless } from './seed.ts';
import { load, saveBlocks, store } from './store.svelte.ts';
import { THEMES, themeOf, type Theme } from './themes.ts';

test('every picture has its file, and none that can be picked has a face', () => {
	const old = Object.keys(FACELESS);
	const used = [...IMAGES, ...Object.values(ACTIVITIES), 'pill', 'footprints'];
	expect([...used, ...old].filter((name) => !existsSync(`static/icons/${name}.svg`))).toEqual([]);
	expect(used.filter((name) => old.includes(name) || /face|person|people/.test(name))).toEqual([]);
});

test('an icon saved with an earlier picture shows the new one, and one picked by hand stays', async () => {
	await load();
	await saveBlocks([...store.savedBlocks, { id: 'mine', name: 'Mine', kind: 'icons', order: 99, icons: [{ id: 'mine.sad', label: 'sad day', image: 'pensive-face' }, { id: 'mine.cat', label: 'cat', image: 'cat-face' }, { id: 'mine.owl', label: 'owl', image: 'owl' }] }]);
	await load();
	expect(store.icons.get('mine.sad')?.image).toBe('balance-scale');
	expect(store.icons.get('mine.cat')?.image).toBe('cat-face');
	expect(store.icons.get('mine.owl')?.image).toBe('owl');
	for (const [id, before, now] of [['symptoms.little-sleep', 'owl', 'crescent-moon'], ['emotions.annoyed', 'mosquito', 'cactus'], ['emotions.bored', 'sloth', 'mantelpiece-clock']]) {
		expect(store.icons.has(id)).toBe(true);
		expect(faceless({ id, image: before })).toBe(now);
	}
	expect(store.savedBlocks.at(-1)?.icons[0].image).toBe('pensive-face'); // nothing is rewritten, or every device would have to sync it
});

test('a theme from a newer version shows the beans, and a backup can still be made', async () => {
	for (const name of ['rockets', 'constructor']) expect(themeOf(name)).toBe(THEMES.classic);
	expect(Object.values(THEMES).filter(({ faces }) => faces)).toEqual([THEMES.stars, THEMES.classic, THEMES.sky, THEMES.garden]);
	const file = await makeBackup({ theme: 'system', beans: 'rockets' as Theme, weekStart: 0, conditions: [], scales: [] });
	expect((await readBackup(file)).settings.beans).toBe('classic');
});
