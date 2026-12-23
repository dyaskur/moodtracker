import type { Scale } from './db.ts';

const defaults = {
	theme: 'system' as 'system' | 'light' | 'dark',
	weekStart: 0 as 0 | 1, // 0 Sunday, 1 Monday
	conditions: [] as string[],
	scales: ['elevated', 'depressed', 'irritable', 'anxious'] as Scale[], // rows shown in Highs & lows
	welcomed: false,
	installDismissed: false // the card on the calendar
};

export const settings: typeof defaults = $state({ ...defaults, ...JSON.parse(localStorage.getItem('settings') ?? '{}') });

// Another window changed them. Without this, the next change here would write the old ones back.
addEventListener('storage', (e) => { if (e.key === 'settings' && e.newValue) Object.assign(settings, JSON.parse(e.newValue)); });

$effect.root(() => {
	$effect(() => localStorage.setItem('settings', JSON.stringify(settings)));
});
