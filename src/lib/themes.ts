import type { Mood } from './db.ts';
import type { Text } from './text.ts';

/** One shape. Colours are looked up where it is drawn: 'bean' is the mood's own colour, 'extra' a second one per theme.
 * Everything is a path, because the month's picture draws the same shapes on a canvas. */
export interface Shape {
	d: string;
	fill?: Paint;
	line?: Paint;
	width?: number; // of the line, 4.5 when missing
}
type Paint = 'bean' | 'extra' | 'ink' | 'tear' | `#${string}`;
type Look = Shape[];
type Place = { x: number; y: number; scale: number }; // of the middle of a face

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0 ${r} ${r} 0 1 0-${2 * r} 0z`;
/** Petals or rays around the middle: `inner` and `outer` are distances from it, `wide` is half their width in degrees. */
function around(count: number, inner: number, outer: number, wide: number) {
	const at = (degrees: number, r: number) => [50 + r * Math.sin((degrees * Math.PI) / 180), 50 - r * Math.cos((degrees * Math.PI) / 180)].map((n) => n.toFixed(1)).join(' ');
	return Array.from({ length: count }, (_, i) => {
		const a = (i * 360) / count;
		return `M${at(a - wide, inner)}Q${at(a - wide, (inner + outer) / 2)} ${at(a, outer)}Q${at(a + wide, (inner + outer) / 2)} ${at(a + wide, inner)}z`;
	}).join('');
}

export const FACES: Record<Mood, Shape[]> = {
	5: [{ d: `M31 52q19 6 38 0q0 21-19 21t-19-21z${dot(35, 40, 4)}${dot(65, 40, 4)}`, fill: 'ink' }],
	4: [{ d: 'M39 55q11 10 22 0', line: 'ink' }, { d: dot(35, 42, 4) + dot(65, 42, 4), fill: 'ink' }],
	3: [{ d: 'M42 58h16', line: 'ink' }, { d: dot(35, 44, 4) + dot(65, 44, 4), fill: 'ink' }],
	2: [{ d: 'M39 63q11-10 22 0', line: 'ink' }, { d: dot(35, 44, 4) + dot(65, 44, 4), fill: 'ink' }],
	1: [{ d: 'M29 45l9-4M71 45l-9-4', line: 'ink' }, { d: 'M32 69q1-17 18-17t18 17q-18-6-36 0z', fill: 'ink' }, { d: 'M73 48q6 8 0 12q-6-4 0-12z', fill: 'tear' }]
};

const round: Look = [{ d: 'M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z', fill: 'bean' }];
const middle: Place = { x: 50, y: 50, scale: 1 };
const cloud = (top: number) => `M27 ${top + 70}C13 ${top + 70} 3 ${top + 60} 3 ${top + 47}C3 ${top + 35} 11 ${top + 26} 22 ${top + 25}C25 ${top + 10} 37 ${top} 51 ${top}C66 ${top} 77 ${top + 10} 80 ${top + 25}C90 ${top + 27} 97 ${top + 36} 97 ${top + 47}C97 ${top + 60} 87 ${top + 70} 74 ${top + 70}z`;

const star: Look = [{ d: 'M50 12L61.5 36.5L88 40L68.5 58.5L73.5 85L50 72L26.5 85L31.5 58.5L12 40L38.5 36.5z', fill: 'bean', line: 'bean', width: 12 }];
const onStar: Place = { x: 50, y: 53, scale: 0.7 };
/** Four points, as stars twinkle. */
const twinkle = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`;

function balloon(x: number, y: number, r: number, side: string, middle: string) {
	const p = (dx: number, dy: number) => `${(x + dx * r).toFixed(1)} ${(y + dy * r).toFixed(1)}`;
	return [
		{ d: `M${p(1, 0)}A${r} ${r} 0 1 0 ${p(-1, 0)}C${p(-1, 0.6)} ${p(-0.4, 0.9)} ${p(-0.22, 1.4)}L${p(0.22, 1.4)}C${p(0.4, 0.9)} ${p(1, 0.6)} ${p(1, 0)}z`, fill: side },
		{ d: `M${p(0, -1)}C${p(-0.6, -0.6)} ${p(-0.6, 0.7)} ${p(-0.12, 1.4)}L${p(0.12, 1.4)}C${p(0.6, 0.7)} ${p(0.6, -0.6)} ${p(0, -1)}z`, fill: middle },
		{ d: `M${p(-0.22, 1.6)}L${p(0.22, 1.6)}L${p(0.18, 2)}L${p(-0.18, 2)}z`, fill: 'light-dark(#c9a58c, #4c4550)' }
	];
}

/** Colours are 'light-dark()', so one drawing serves both. */
interface Scenery {
	sky: string; // the colour the page fades to
	shapes: { d: string; fill: string }[]; // in a box of 480 by 240 that stands on the tab bar; wider screens see further to the sides
}

/** Moves a path of absolute M, L, C and Q: made larger, turned, then put at x, y. A canvas and a mask need no groups that way. */
function put(d: string, x: number, y: number, sx: number, sy = Math.abs(sx), degrees = 0) {
	const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
	return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${(x + a * sx * cos - b * sy * sin).toFixed(1)} ${(y + a * sx * sin + b * sy * cos).toFixed(1)}`);
}

// The plant: the same pot every time, and what grows in it.
const POT: Look = [{ d: 'M33 80h34l-4 18H37z', fill: '#c97b52' }, { d: 'M29 73h42v8H29z', fill: '#dc9068' }];
const LEAF = 'M0 0C6 -16 24 -19 34 -12C28 4 14 8 0 0z';
const leaf = (x: number, y: number, side: number, fill: Paint, degrees = 0, tall = 1): Shape => ({ d: put(LEAF, x, y, side, tall, degrees), fill });
const stem = (d: string, line: Paint = '#5a9e57'): Shape => ({ d, line, width: 5 });

// The lantern: bright glass and a large flame, or grey glass and none.
function lantern(glass: Paint, metal: Paint, flame: number): Look {
	return [
		{ d: 'M50 4a6 6 0 1 0 .01 0z', line: metal, width: 4 },
		{ d: 'M50 15C66 17 76 25 79 36H21C24 25 34 17 50 15z', fill: metal },
		{ d: 'M26 38H74L79 58L70 86H30L21 58z', fill: glass },
		...(flame ? [
			{ d: put('M0 0C-17 -1 -17 -20 -6 -29C1 -35 4 -39 5 -44C15 -34 22 -22 16 -8C13 -2 7 0 0 0z', 50, 84, flame), fill: '#e8792a' as const },
			{ d: put('M0 -2C-8 -3 -8 -14 0 -23C8 -14 8 -3 0 -2z', 50, 84, flame), fill: '#fff0b3' as const }
		] : [{ d: 'M50 84v-9', line: '#4e525c' as const, width: 4 }]),
		{ d: 'M37 38L33 58L39 86M63 38L67 58L61 86', line: metal, width: 3 },
		{ d: 'M27 86h46l5 12H22z', fill: metal }
	];
}

// The glass of tea: `top` is where the tea begins, from 34, full, to 82, empty.
function tea(top: number, steam: number[], fill: Paint = 'bean'): Look {
	const side = ((top - 28) * 9) / 56;
	return [
		...steam.map((x): Shape => ({ d: `M${x} 21C${x - 7} 14 ${x + 7} 10 ${x} 3`, line: '#a9b4bd', width: 4 })),
		{ d: 'M76 40C98 35 98 70 71 70', line: '#8fb8c6', width: 6 },
		{ d: 'M10 28H80L71 82Q70 88 64 88H26Q20 88 19 82z', fill: '#d3e8ee' },
		...(top < 82 ? [{ d: `M${10 + side} ${top}H${80 - side}L71 82Q70 88 64 88H26Q20 88 19 82z`, fill }] : []),
		{ d: 'M10 28H80', line: '#8fb8c6', width: 4 },
		{ d: 'M6 91H84Q80 99 72 99H18Q10 99 6 91z', fill: '#8fb8c6' }
	];
}

/** A theme is five looks and what is behind the calendar. Its colours are in app.css, under [data-beans].
 * One without `faces` says the mood with a thing, so where one is picked its name stands below it. */
export const THEMES: Record<'stars' | 'classic' | 'sky' | 'garden' | 'plant' | 'lantern' | 'tea', { name: Text; faces?: Record<Mood, Place>; looks: Record<Mood, Look>; scenery?: Scenery }> = {
	stars: {
		name: 'Stars',
		faces: { 5: onStar, 4: onStar, 3: onStar, 2: onStar, 1: onStar },
		looks: { 5: star, 4: star, 3: star, 2: star, 1: star },
		scenery: {
			sky: 'light-dark(#e3e6fb, #1a1d3c)',
			shapes: [
				{ d: [[44, 40, 5], [150, 84, 4], [262, 30, 5], [356, 92, 4], [440, 46, 6], [-80, 60, 5], [-230, 30, 4], [560, 70, 5], [700, 40, 4], [90, -90, 4], [330, -140, 5], [210, -260, 4], [30, -330, 5], [440, -300, 4]].map(([x, y, r]) => twinkle(x, y, r)).join(''), fill: 'light-dark(#f7cf63, #ffe08a)' },
				{ d: 'M400 108A27 27 0 1 0 424 146A22 22 0 0 1 400 108z', fill: 'light-dark(#fbdc82, #ffd45c)' },
				{ d: 'M-1400 240V172q140-50 280 0t280 0 280 0 280 0 280 0 280 0 280 0 280 0 280 0V240z', fill: 'light-dark(#cdd2f3, #252a52)' },
				{ d: 'M-1500 240V198q170-46 340 0t340 0 340 0 340 0 340 0 340 0 340 0 340 0V240z', fill: 'light-dark(#b9c0ec, #2e3463)' }
			]
		}
	},
	classic: { name: 'Beans', faces: { 5: middle, 4: middle, 3: middle, 2: middle, 1: middle }, looks: { 5: round, 4: round, 3: round, 2: round, 1: round } },
	sky: {
		name: 'Sky',
		looks: {
			5: [{ d: around(12, 30, 50, 10), fill: 'extra' }, { d: dot(50, 50, 35), fill: 'bean' }],
			4: [{ d: dot(72, 27, 21), fill: 'extra' }, { d: cloud(18), fill: 'bean' }],
			3: [{ d: cloud(15), fill: 'bean' }],
			2: [{ d: 'M26 76q8 10 0 16q-8-6 0-16zM50 80q8 10 0 16q-8-6 0-16zM74 76q8 10 0 16q-8-6 0-16z', fill: 'extra' }, { d: cloud(4), fill: 'bean' }],
			1: [{ d: 'M52 66L34 86h12l-6 14 22-21H50l9-13z', fill: 'extra' }, { d: cloud(2), fill: 'bean' }]
		},
		faces: { 5: { x: 50, y: 50, scale: 0.86 }, 4: { x: 50, y: 56, scale: 0.94 }, 3: { x: 50, y: 53, scale: 0.94 }, 2: { x: 50, y: 41, scale: 0.94 }, 1: { x: 50, y: 40, scale: 0.94 } },
		scenery: {
			sky: 'light-dark(#d3e8f6, #1b2838)',
			shapes: [
				// Stars, only at night
				{ d: [[40, 60, 1.6], [96, 22, 1.2], [150, 74, 1.4], [212, 34, 1.7], [268, 88, 1.2], [330, 18, 1.5], [394, 66, 1.3], [448, 30, 1.7], [-90, 40, 1.5], [-210, 80, 1.3], [570, 50, 1.5], [690, 84, 1.3], [70, -150, 1.4], [178, -60, 1.3], [300, -210, 1.5], [420, -120, 1.3], [236, -300, 1.2], [24, -330, 1.4], [452, -350, 1.3]].map(([x, y, r]) => dot(x, y, r)).join(''), fill: 'light-dark(#fff0, #dbe6f4)' },
				...balloon(78, 132, 15, 'light-dark(#f7c9bd, #59475a)', 'light-dark(#fde7dd, #6d586c)'),
				...balloon(405, 108, 11, 'light-dark(#fbe0a0, #575042)', 'light-dark(#fff2cf, #6b6350)'),
				// Hills, the nearest last
				{ d: 'M-1400 240V170q140-50 280 0t280 0 280 0 280 0 280 0 280 0 280 0 280 0 280 0V240z', fill: 'light-dark(#c3dfd8, #1d3236)' },
				{ d: 'M-1500 240V196q170-46 340 0t340 0 340 0 340 0 340 0 340 0 340 0 340 0V240z', fill: 'light-dark(#b3d8bd, #20382f)' }
			]
		}
	},
	garden: {
		name: 'Garden',
		looks: {
			5: [{ d: around(14, 24, 50, 15), fill: 'bean' }, { d: dot(50, 50, 31), fill: 'extra' }],
			4: [{ d: [0, 72, 144, 216, 288].map((a) => dot(Math.round(50 + 26 * Math.sin((a * Math.PI) / 180)), Math.round(51 - 26 * Math.cos((a * Math.PI) / 180)), 21)).join(''), fill: 'bean' }, { d: dot(50, 51, 27), fill: 'extra' }],
			3: [{ d: 'M50 2C78 16 94 36 90 62 87 84 70 95 50 95S13 84 10 62C6 36 22 16 50 2z', fill: 'bean' }, { d: 'M48 93h4v7h-4zM49 8h2v24h-2z', fill: 'extra' }],
			2: [{ d: 'M47 1h6v14h-6z', fill: 'extra' }, { d: 'M50 9c22 0 33 16 34 38 1 16 5 26 12 34-5 9-16 10-23 3-6 9-17 9-23 0-6 9-17 9-23 0-7 7-18 6-23-3 7-8 11-18 12-34C17 25 28 9 50 9z', fill: 'bean' }],
			1: [{ d: 'M14 38c0 36 20 50 36 61 16-11 36-25 36-61z', fill: 'bean' }, { d: 'M46 2h8v12c24 1 40 10 40 22 0 5-4 7-9 7H15c-5 0-9-2-9-7 0-12 16-21 40-22z', fill: 'extra' }]
		},
		faces: { 5: { x: 50, y: 50, scale: 0.76 }, 4: { x: 50, y: 51, scale: 0.72 }, 3: { x: 50, y: 60, scale: 0.9 }, 2: { x: 50, y: 50, scale: 0.86 }, 1: { x: 50, y: 65, scale: 0.72 } },
		scenery: {
			sky: 'light-dark(#eaf2d8, #1f2a20)',
			shapes: [
				{ d: 'M-1400 240V176q160-60 320 0t320 0 320 0 320 0 320 0 320 0 320 0 320 0V240z', fill: 'light-dark(#d3e6b8, #263a28)' },
				// Stems and leaves
				{ d: 'M57 214q-3-40 1-74h4q-4 34-1 74zM60 188q14-16 26-12-6 16-26 16zM97 214q3-24-1-46h4q4 22 1 46zM386 214q3-38-1-66h4q4 28 1 66zM388 190q-14-14-25-9 7 14 25 13zM428 214q-3-22 0-40h4q-3 18 0 40z', fill: 'light-dark(#a9cf93, #37543a)' },
				{ d: [[60, 130], [98, 162], [387, 138], [430, 168]].map(([x, y], i) => [0, 72, 144, 216, 288].map((a) => dot(Math.round((x + (i % 2 ? 7 : 10) * Math.sin((a * Math.PI) / 180)) * 10) / 10, Math.round((y - (i % 2 ? 7 : 10) * Math.cos((a * Math.PI) / 180)) * 10) / 10, i % 2 ? 6 : 8)).join('')).join(''), fill: 'light-dark(#fbd0d9, #6b4f5b)' },
				{ d: dot(60, 130, 7) + dot(98, 162, 5) + dot(387, 138, 7) + dot(430, 168, 5), fill: 'light-dark(#fbe39a, #8d7a4b)' },
				{ d: 'M-1500 240V206q190-34 380 0t380 0 380 0 380 0 380 0 380 0 380 0V240z', fill: 'light-dark(#bfdca4, #2c4630)' }
			]
		}
	},
	plant: {
		name: 'Growing plant',
		looks: {
			5: [stem('M50 74V38'), leaf(50, 66, 1, '#6db566'), leaf(50, 60, -1, '#6db566'), { d: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => dot(Math.round(50 + 18 * Math.sin((i * Math.PI) / 4)), Math.round(26 - 18 * Math.cos((i * Math.PI) / 4)), 9)).join(''), fill: 'bean' }, { d: dot(50, 26, 11), fill: '#fbd25d' }, ...POT],
			4: [stem('M50 74V38'), leaf(50, 66, 1, '#6db566'), leaf(50, 58, -1, '#6db566'), { d: 'M50 42C32 38 32 18 38 4L50 15L62 4C68 18 68 38 50 42z', fill: '#f58fa9' }, { d: 'M50 45C39 45 33 37 33 29C44 29 50 36 50 45C50 36 56 29 67 29C67 37 61 45 50 45z', fill: '#5a9e57' }, ...POT],
			3: [stem('M50 74V26'), leaf(50, 68, 1, '#6db566'), leaf(50, 60, -1, '#6db566'), leaf(50, 46, 0.9, '#8fcb80', 0, 0.9), leaf(50, 38, -0.9, '#8fcb80', 0, 0.9), { d: put(LEAF, 50, 30, 0.7, 0.8, -62), fill: '#a7d99a' }, ...POT],
			2: [stem('M48 74C44 44 52 22 68 28C76 31 78 38 78 46', '#93a052'), { d: put(LEAF, 78, 44, 0.9, 0.9, 98), fill: '#b3a04f' }, { d: put(LEAF, 47, 58, 0.85, 0.85, 150), fill: '#a9ae5c' }, ...POT],
			1: [{ d: 'M50 74L47 42L58 18M47 48L30 32M49 60L66 44M54 27L46 14', line: 'bean', width: 5 }, { d: put(LEAF, 73, 97, 0.7, 0.7, 0), fill: '#b08a5e' }, ...POT, { d: 'M44 80L49 87L45 93', line: '#8f4f31', width: 3 }]
		}
	},
	lantern: {
		name: 'Lantern',
		looks: {
			5: [{ d: around(12, 42, 50, 7), fill: '#ffc53d' }, { d: dot(50, 52, 41), fill: '#ffe07a' }, ...lantern('#ffe98f', '#a8743c', 1.08)],
			4: lantern('#ffd76b', '#a8743c', 0.86),
			3: lantern('#dd9a58', '#8f6238', 0.6),
			2: lantern('#ab8a78', '#7d6252', 0.34),
			1: lantern('#7f8694', '#585e6b', 0)
		}
	},
	tea: {
		name: 'Cup of tea',
		looks: { 5: tea(33, [28, 45, 62]), 4: tea(44, [45]), 3: tea(56, []), 2: tea(71, [], '#cf9a63'), 1: tea(82, []) }
	}
};
/** A newer version may sync the name of a theme that this one doesn't have yet. */
export const themeOf = (name: string) => (Object.hasOwn(THEMES, name) ? THEMES[name as Theme] : THEMES.classic);
export type Theme = keyof typeof THEMES;
