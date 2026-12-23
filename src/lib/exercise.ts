import { number, t } from './text.ts';

/** What can be picked, with its picture in static/icons. A day keeps the name, so it stays readable when this list changes. */
export const ACTIVITIES: Record<string, string> = {
	Walking: 'hiking-boot',
	Running: 'running-shoe',
	Cycling: 'bicycle',
	Swimming: 'person-swimming',
	Strength: 'flexed-biceps',
	Yoga: 'lotus',
	Hiking: 'mountain',
	Football: 'soccer-ball',
	Basketball: 'basketball',
	Badminton: 'badminton',
	Tennis: 'tennis',
	Boxing: 'boxing-glove',
	Skating: 'skateboard',
	Dancing: 'musical-keyboard',
	Other: 'fire'
};

export const exerciseMinutes = (list: { minutes: number }[]) => list.reduce((sum, { minutes }) => sum + minutes, 0);
export const stepCount = (steps: number) => t(steps === 1 ? '{n} step' : '{n} steps', { n: number(steps) });
