import type { Text } from './text.ts';

/** What the app's colour is made of: a hue in degrees, and how strong it is, where 1 is normal and 0 is grey. app.css turns the two into every shade. */
export interface Tint { hue: number; strength: number }

/** 'starlight' and 'leaf' are written by hand in app.css, so their numbers here do nothing. 'own' is `settings.ownColour`. */
export const COLOURS = {
	starlight: { name: 'Starlight', hue: 278, strength: 1 },
	leaf: { name: 'Leaf', hue: 150, strength: 1 },
	lagoon: { name: 'Lagoon', hue: 195, strength: 0.9 },
	ocean: { name: 'Ocean', hue: 250, strength: 1 },
	lavender: { name: 'Lavender', hue: 298, strength: 1 },
	rose: { name: 'Rose', hue: 5, strength: 1.05 },
	sunset: { name: 'Sunset', hue: 50, strength: 1.05 },
	graphite: { name: 'Graphite', hue: 260, strength: 0.08 }
} satisfies Record<string, Tint & { name: Text }>;
export type Colour = keyof typeof COLOURS | 'own';

/** The app's colour on the page. app.html does the same before the first paint. */
export function applyColour({ id, hue, strength }: { id: Colour } & Tint) {
	const root = document.documentElement;
	root.dataset.colour = id;
	root.style.setProperty('--hue', `${hue}`);
	root.style.setProperty('--strength', `${strength}`);
}

/** Any CSS colour as #rrggbb. The phone's status bar may not know oklch(). */
export function toHex(colour: string) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const context = canvas.getContext('2d')!;
	context.fillStyle = colour;
	context.fillRect(0, 0, 1, 1);
	return '#' + [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('');
}
