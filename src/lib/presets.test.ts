import 'fake-indexeddb/auto';
import { beforeAll, expect, test } from 'vitest';
import { alsoTrack, PRESETS, startWith } from './presets.ts';
import { settings } from './settings.svelte.ts';
import { isMain, load, store } from './store.svelte.ts';

beforeAll(load);

const symptoms = () => store.blocks.find((b) => b.id === 'symptoms')!.icons;
const shown = () => symptoms().filter((i) => !i.hidden).map((i) => i.id.split('.')[1]);

test('presets only name symptoms that exist, and together cover all of them', () => {
	const all = symptoms().map((i) => i.id.split('.')[1]);
	const named = new Set(Object.values(PRESETS).join(' ').split(' '));
	expect([...named].filter((id) => !all.includes(id))).toEqual([]);
	expect(all.filter((id) => !named.has(id))).toEqual([]);
});

test('the welcome choice hides the rest, and a later choice only adds', async () => {
	await startWith(['PTSD']);
	expect(shown().length).toBe(9);
	await alsoTrack('Anxiety');
	expect(shown().length).toBe(17); // 9 + 10, with panic attack and avoidance in both
	await startWith([]);
	expect(shown().length).toBe(8);
});

test('symptoms are on every day once a condition is picked, unless they were switched off there', () => {
	const block = store.blocks.find((b) => b.id === 'symptoms')!;
	expect(isMain(block)).toBe(false);
	settings.conditions = ['PTSD'];
	expect([isMain(block), isMain({ ...block, always: false })]).toEqual([true, false]);
	settings.conditions = [];
	expect([isMain(block), isMain({ ...block, always: true })]).toEqual([false, true]);
});
