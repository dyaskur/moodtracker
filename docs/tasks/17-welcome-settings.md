# 17 Welcome and settings

After this task the app starts with one short question, and the settings are complete.

![Welcome](../ref/mock-welcome.png)

## Welcome

The root layout sends the person to `/welcome` while `settings.welcomed` is false. There is one screen, five choices and one button.

- The choices only decide which symptoms are visible, and whether every day shows the Symptoms block. With none picked it waits under "Log more" (`isMain()` in `store.svelte.ts`). Any number can be picked, or none.
- "Start" saves the choice, sets `welcomed` and goes to `/?log`, so the question "How was your day?" is already open. With nothing picked, the first mood is saved after two taps.
- Someone who already has days or medications saved never sees this screen, and opening `/welcome` later goes to the calendar. "Start" would hide symptoms they have chosen themselves. For the same reason it saves nothing if another window was first.
- The five choices are `src/lib/Conditions.svelte`, because Settings shows them too.

`src/lib/presets.ts`

```ts
import { saveBlocks, store } from './store.svelte.ts';

// Which symptoms are visible for each condition. Ids are the part after 'symptoms.' in seed.ts.
export const PRESETS: Record<string, string> = {
	'Bipolar I': 'racing-thoughts little-sleep very-talkative big-spending risky-choices high-energy big-ideas hallucinations paranoid low-energy no-interest hopeless brain-fog',
	'Bipolar II': 'racing-thoughts little-sleep very-talkative big-spending risky-choices high-energy big-ideas low-energy no-interest hopeless brain-fog',
	Depression: 'low-energy no-interest hopeless guilt crying isolated brain-fog appetite-change overslept body-aches',
	PTSD: 'flashback nightmare on-edge startled avoidance numb spaced-out panic-attack isolated',
	Anxiety: 'worrying panic-attack racing-heart restless tense short-breath upset-stomach headache avoidance brain-fog'
};
const NONE_PICKED = 'racing-thoughts little-sleep low-energy no-interest brain-fog worrying panic-attack headache';

const symptoms = (conditions: string[]) =>
	new Set((conditions.map((c) => PRESETS[c]).join(' ') || NONE_PICKED).split(' ').map((id) => `symptoms.${id}`));

/** Welcome screen: show only the symptoms that belong to the picked conditions. */
export function startWith(conditions: string[]) {
	const wanted = symptoms(conditions);
	return saveBlocks(store.blocks.map((block) => block.id === 'symptoms'
		? { ...block, icons: block.icons.map((icon) => ({ ...icon, hidden: !wanted.has(icon.id) })) }
		: block));
}

/** Settings: picking another condition later shows its symptoms, also when the block was hidden, and never hides one the person already has. */
export function alsoTrack(condition: string) {
	const wanted = symptoms([condition]);
	return saveBlocks(store.blocks.map((block) => block.id === 'symptoms'
		? { ...block, hidden: false, icons: block.icons.map((icon) => (wanted.has(icon.id) ? { ...icon, hidden: false } : icon)) }
		: block));
}
```

`src/lib/presets.test.ts`

```ts
import 'fake-indexeddb/auto';
import { beforeAll, expect, test } from 'vitest';
import { alsoTrack, PRESETS, startWith } from './presets.ts';
import { load, store } from './store.svelte.ts';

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
```

The offline tests now start on this screen, so let them tap "Start" before they go on. `scripts/preview.mjs` takes its picture of it before it fills in the days.

## Settings

![Settings](../ref/mock-settings.png)

| Row | What it does |
| --- | --- |
| Customize blocks | Opens `/customize` |
| Medications | Opens `/medications`, with the number of current ones |
| What I track | Opens the five conditions. Adding one calls `alsoTrack`, which also brings back a hidden Symptoms block. Removing one hides no symptom, but without any the block waits under "Log more". "Always show on a day" in Customize wins over both |
| Theme | System, Light or Dark |
| Week starts on | Sunday or Monday |
| Install the app | Added in task 18 |

When the theme changes, the phone's status bar has to follow. Keep `<meta name="theme-color">` equal to the page background with a `MediaQuery` from `svelte/reactivity`. The script in `app.html` sets it too, for the moment before the app has started.

Every change writes all settings at once. So when another window changes them, take over its values (the `storage` event), or the next change here writes the old ones back.

## Done when

- [x] Both screens match the pictures in light and dark.
- [x] In a new browser profile, "Start" and one bean are enough to save the first mood.
- [x] Picking PTSD shows 9 symptoms. Adding Anxiety later shows 17 and hides none.
- [x] After picking a condition, the first day shows its symptoms without opening "Log more".
- [x] A chosen dark theme on a light phone never flashes white at the start.
- [x] `npm test` passes.
