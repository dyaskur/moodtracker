import type { Scale } from './db.ts';
import type { Language } from './text.ts';
import type { Theme } from './themes.ts';

const defaults = {
	language: (navigator.language.startsWith('id') ? 'id' : 'en') as Language, // the phone's own at first
	theme: 'system' as 'system' | 'light' | 'dark',
	beans: 'classic' as Theme, // how the beans and the calendar look
	weekStart: 0 as 0 | 1, // 0 Sunday, 1 Monday
	conditions: [] as string[],
	scales: ['elevated', 'depressed', 'irritable', 'anxious'] as Scale[], // which of our rows Highs & lows shows
	sleepTimes: false, // whether a new day asks when the person slept, instead of how long
	noteFont: 'sans' as 'sans' | 'serif', // of the note on the day page
	fortune: '', // the day a fortune cookie was last opened
	backedUp: '', // the day of the last backup
	pin: '', // four digits; empty = no lock
	pinEnds: 0, // when a forgotten PIN stops working; 0 = it wasn't forgotten
	welcomed: false,
	installDismissed: false // the card on the calendar
};

export const settings: typeof defaults = $state({ ...defaults, ...JSON.parse(localStorage.getItem('settings') ?? '{}') });

// Another window changed them. Without this, the next change here would write the old ones back.
addEventListener('storage', (e) => { if (e.key === 'settings' && e.newValue) Object.assign(settings, JSON.parse(e.newValue)); });

$effect.root(() => {
	$effect(() => localStorage.setItem('settings', JSON.stringify(settings)));
});
