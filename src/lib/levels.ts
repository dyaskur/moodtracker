import type { Scale } from './db.ts';
import type { Text } from './text.ts';

export const LEVELS: Text[] = ['None', 'Mild', 'Moderate', 'Severe'];

type Hints = [Text, Text, Text, Text];

/** For a row the person named: they know what it is about. */
export const ANY_HINTS: Hints = ['not today.', 'there, and still did the usual things.', 'got in the way of some things.', "couldn't manage a usual day."];

/** What each level means, shown under the grid after a tap. Index 0 is 'None'. */
export const SCALES: Record<Scale, { label: Text; hints: Hints }> = {
	elevated: {
		label: 'Elevated',
		hints: ['no unusual highs.', 'more energy than usual, and the day still went fine.', 'hard to stay on one thing, or other people noticed.', "couldn't manage a usual day, or needed urgent help."]
	},
	depressed: {
		label: 'Depressed',
		hints: ['no unusual lows.', 'low, and still did the usual things.', 'getting things done took real effort.', "couldn't manage a usual day."]
	},
	irritable: {
		label: 'Irritable',
		hints: ['calm with people.', 'easily annoyed, and kept it in.', 'snapped at someone, or had to walk away.', 'anger took over the day.']
	},
	anxious: {
		label: 'Anxious',
		hints: ['no unusual worry.', 'on edge, and still did the usual things.', 'worry got in the way, or something was avoided.', 'panic or fear stopped the day.']
	}
};
