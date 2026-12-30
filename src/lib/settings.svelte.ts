import type { Scale } from './db.ts';
import { COLOURS, type Colour, type Tint } from './colours.ts';
import type { Language } from './text.ts';
import type { Theme } from './themes.ts';
import { equal, preferenceKeys, preferencesOf, recoverPreferences, writePreferences, type Preferences } from './sync-db.ts';

const defaults = {
	language: (navigator.language.startsWith('id') ? 'id' : 'en') as Language, // the phone's own at first
	theme: 'system' as 'system' | 'light' | 'dark',
	beans: 'stars' as Theme, // how the beans and the calendar look
	weekStart: 0 as 0 | 1, // 0 Sunday, 1 Monday
	conditions: [] as string[],
	scales: ['elevated', 'depressed', 'irritable', 'anxious'] as Scale[], // which of our rows Highs & lows shows
	sleepTimes: false, // whether a new day asks when the person slept, instead of how long
	noteFont: 'sans' as 'sans' | 'serif', // of the note on the day page
	fortune: '', // the day a fortune cookie was last opened
	backedUp: '', // the day of the last backup
	pin: '', // four digits; empty = no lock
	pinEnds: 0, // when a forgotten PIN stops working; 0 = it wasn't forgotten
	// These three are for this device only: versions that don't know them would refuse synced settings that have them.
	colour: { id: 'starlight', hue: COLOURS.starlight.hue, strength: COLOURS.starlight.strength } as { id: Colour } & Tint, // of the app, with its numbers, so that app.html needs no list
	ownColour: { hue: 275, strength: 1 } as Tint, // the one the person made, kept while another is chosen
	streak: true, // whether this device's report shows the days in a row
	widgetMood: null as boolean | null, // whether this phone's widget shows today's mood; null = only without a PIN
	notifications: {
		meds: false, goals: false, mood: false, journal: false, weekly: false, details: false,
		moodTime: '20:00', journalTime: '21:00', weeklyTime: '18:00', weekday: 0, snooze: 10,
		doses: {} as Record<string, string[]>
	},
	wearChannel: null as string | null, // device only. Rotates when watch sharing is re-enabled
	welcomed: false,
	installDismissed: false // the card on the calendar
};

function readStored<Value extends object>(key: string, fallback: Value): Value {
	try {
		const value = JSON.parse(localStorage.getItem(key) ?? 'null');
		if (value && typeof value === 'object' && !Array.isArray(value)) return { ...fallback, ...value };
	} catch { /* A damaged device-only cache must not prevent opening the journal. */ }
	return fallback;
}

export const settings: typeof defaults = $state(readStored('settings', defaults));
// Keep the committed baseline across reloads so an edit survives navigation before its async write finishes.
let observed = preferencesOf(JSON.parse(JSON.stringify(readStored('preferences-observed', settings))));
let scheduled = observed;
let ready = $state(false);
export const preferenceSave = $state({ failed: false });
let saving = Promise.resolve();

/** Recover a remote settings commit even if this window closed before localStorage was updated. */
export async function applyCloudPreferences() {
	await recoverPreferences((data) => {
		observed = data;
		localStorage.setItem('preferences-observed', JSON.stringify(data));
		Object.assign(settings, data);
		localStorage.setItem('settings', JSON.stringify(settings));
	});
}

export async function initializePreferences() {
	await applyCloudPreferences();
	ready = true;
}

export function savePreferences(force: (keyof Preferences)[] = []) {
	const data = preferencesOf(JSON.parse(JSON.stringify(settings)));
	const base = observed;
	const previous = scheduled;
	scheduled = data; // retain explicit reversals made before an earlier save commits
	saving = saving.catch(() => {}).then(() => writePreferences(data, base, previous, force)).then((merged) => {
		// Adopt unrelated committed fields without erasing edits made while this save waited.
		const current = preferencesOf(JSON.parse(JSON.stringify(settings)));
		const adopted = Object.fromEntries(preferenceKeys.filter((key) => equal(current[key], data[key]) && !equal(current[key], merged[key])).map((key) => [key, merged[key]]));
		if (scheduled === data) scheduled = { ...scheduled, ...adopted };
		Object.assign(settings, adopted);
		observed = merged;
		localStorage.setItem('preferences-observed', JSON.stringify(merged));
	})
		.then(() => { preferenceSave.failed = false; }, (error) => { preferenceSave.failed = true; throw error; });
	return saving;
}

// Another window changed them. Without this, the next change here would write the old ones back.
addEventListener('storage', (e) => { if (e.key === 'settings' && e.newValue) {
	const data = JSON.parse(e.newValue);
	observed = preferencesOf(data);
	Object.assign(settings, data);
} });

$effect.root(() => {
	$effect(() => localStorage.setItem('settings', JSON.stringify(settings)));
	$effect(() => {
		if (!ready) return;
		JSON.stringify(preferencesOf(settings));
		void savePreferences().catch(console.error);
	});
});
