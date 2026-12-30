import 'fake-indexeddb/auto';
import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ACTIVITIES } from './exercise.ts';
import { FACELESS, IMAGES } from './seed.ts';
import { load, saveBlocks, store } from './store.svelte.ts';
import { THEMES, themeOf } from './themes.ts';

test('every picture has its file, and none that can be picked has a face', () => {
	const old = Object.keys(FACELESS);
	const used = [...IMAGES, ...Object.values(ACTIVITIES), 'pill', 'footprints'];
	expect([...used, ...old].filter((name) => !existsSync(`static/icons/${name}.svg`))).toEqual([]);
	expect(used.filter((name) => old.includes(name) || /face|person|people/.test(name))).toEqual([]);
});

test('an icon saved with an earlier picture shows the new one, and one picked by hand stays', async () => {
	await load();
	await saveBlocks([...store.savedBlocks, { id: 'mine', name: 'Mine', kind: 'icons', order: 99, icons: [{ id: 'mine.sad', label: 'sad day', image: 'pensive-face' }, { id: 'mine.cat', label: 'cat', image: 'cat-face' }] }]);
	await load();
	expect(store.icons.get('mine.sad')?.image).toBe('balance-scale');
	expect(store.icons.get('mine.cat')?.image).toBe('cat-face');
	expect(store.savedBlocks.at(-1)?.icons[0].image).toBe('pensive-face'); // nothing is rewritten, or every device would have to sync it
});

test('a theme from a newer version shows the beans', () => {
	expect(themeOf('rockets')).toBe(THEMES.classic);
	expect(Object.values(THEMES).filter(({ faces }) => faces)).toEqual([THEMES.classic, THEMES.sky, THEMES.garden]);
});
