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
