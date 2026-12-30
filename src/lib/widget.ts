import type { Mood } from './db.ts';

/** What the widget may know. Mood 0 only says that the day has one. */
export const widgetState = (today: string, mood: Mood | undefined, visible: boolean) => ({ date: mood ? today : '', mood: mood && visible ? mood : 0 });
export const showsMood = ({ widgetMood, pin }: { widgetMood: boolean | null; pin: string }) => widgetMood ?? !pin;
/** Both native apps share today's state with their Home Screen widget; only Android can offer to pin it. */
export const widgetSupport = (platform: string) => ({ available: platform === 'android' || platform === 'ios', canPin: platform === 'android' });

/** Widget links may also come from other apps. Never write a mood on receipt. */
export function widgetMood(url: string): Mood | undefined {
	const match = /^moodtracker:\/\/checkin\/([1-5])$/.exec(url);
	return match ? Number(match[1]) as Mood : undefined;
}
