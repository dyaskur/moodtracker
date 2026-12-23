import { ID } from './text.id.ts';
import { settings } from './settings.svelte.ts';

/** To add a language, add it here and give it a file like text.id.ts. */
export const LANGUAGES = {
	en: { name: 'English', locale: 'en-US' },
	id: { name: 'Indonesia', locale: 'id-ID' }
};
export type Language = keyof typeof LANGUAGES;

/** Every text of the app, in English. One without a translation doesn't pass `npm run check`. */
export type Text = keyof typeof ID;

/** A text in the chosen language, with `{name}` filled in from `values`. */
export function t(text: Text, values: Record<string, string | number> = {}) {
	const words: string = settings.language === 'id' ? ID[text] : text;
	return words.replace(/\{(\w+)\}/g, (_, name) => `${values[name]}`);
}

/** A text in every language, to recognise one that was saved before the language changed. */
export const inEvery = (text: Text): string[] => [text, ID[text]];

/** For a name that can be one of ours, such as 'walk' or 'Running'. Any other stays as it is. */
export const named = (name: string) => (Object.hasOwn(ID, name) ? t(name as Text) : name);

export const locale = () => LANGUAGES[settings.language].locale;

/** 4833 becomes 4,833 or 4.833, and with one digit 3.45 becomes 3.5 or 3,5. */
export const number = (n: number, digits = 0) => n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
