import type { Mood } from './db.ts';

/** Widget links may also come from other apps. Never write a mood on receipt. */
export function widgetMood(url: string): Mood | undefined {
	const match = /^moodtracker:\/\/checkin\/([1-5])$/.exec(url);
	return match ? Number(match[1]) as Mood : undefined;
}
