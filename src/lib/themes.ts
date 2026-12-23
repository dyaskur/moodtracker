import type { Mood } from './db.ts';
import type { Text } from './text.ts';

/** One shape. Colours are looked up where it is drawn: 'bean' is the mood's own colour, 'extra' a second one per theme.
 * Everything is a path, because the month's picture draws the same shapes on a canvas. */
export interface Shape {
	d: string;
	fill?: Paint;
	line?: Paint;
}
type Paint = 'bean' | 'extra' | 'ink' | 'tear';
interface Look {
	body: Shape[];
	face?: { x: number; y: number; scale: number }; // where the middle of the face goes, if not at 50, 50
}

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

const round: Look = { body: [{ d: 'M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z', fill: 'bean' }] };
const cloud = (top: number) => `M27 ${top + 70}C13 ${top + 70} 3 ${top + 60} 3 ${top + 47}C3 ${top + 35} 11 ${top + 26} 22 ${top + 25}C25 ${top + 10} 37 ${top} 51 ${top}C66 ${top} 77 ${top + 10} 80 ${top + 25}C90 ${top + 27} 97 ${top + 36} 97 ${top + 47}C97 ${top + 60} 87 ${top + 70} 74 ${top + 70}z`;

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

/** A theme is five looks and what is behind the calendar. Its colours are in app.css, under [data-beans]. */
export const THEMES: Record<'classic' | 'sky' | 'garden', { name: Text; looks: Record<Mood, Look>; scenery?: Scenery }> = {
	classic: { name: 'Beans', looks: { 5: round, 4: round, 3: round, 2: round, 1: round } },
	sky: {
		name: 'Sky',
		looks: {
			5: { body: [{ d: around(12, 30, 50, 10), fill: 'extra' }, { d: dot(50, 50, 35), fill: 'bean' }], face: { x: 50, y: 50, scale: 0.86 } },
			4: { body: [{ d: dot(72, 27, 21), fill: 'extra' }, { d: cloud(18), fill: 'bean' }], face: { x: 50, y: 56, scale: 0.94 } },
			3: { body: [{ d: cloud(15), fill: 'bean' }], face: { x: 50, y: 53, scale: 0.94 } },
			2: { body: [{ d: 'M26 76q8 10 0 16q-8-6 0-16zM50 80q8 10 0 16q-8-6 0-16zM74 76q8 10 0 16q-8-6 0-16z', fill: 'extra' }, { d: cloud(4), fill: 'bean' }], face: { x: 50, y: 41, scale: 0.94 } },
			1: { body: [{ d: 'M52 66L34 86h12l-6 14 22-21H50l9-13z', fill: 'extra' }, { d: cloud(2), fill: 'bean' }], face: { x: 50, y: 40, scale: 0.94 } }
		},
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
			5: { body: [{ d: around(14, 24, 50, 15), fill: 'bean' }, { d: dot(50, 50, 31), fill: 'extra' }], face: { x: 50, y: 50, scale: 0.76 } },
			4: { body: [{ d: [0, 72, 144, 216, 288].map((a) => dot(Math.round(50 + 26 * Math.sin((a * Math.PI) / 180)), Math.round(51 - 26 * Math.cos((a * Math.PI) / 180)), 21)).join(''), fill: 'bean' }, { d: dot(50, 51, 27), fill: 'extra' }], face: { x: 50, y: 51, scale: 0.72 } },
			3: { body: [{ d: 'M50 2C78 16 94 36 90 62 87 84 70 95 50 95S13 84 10 62C6 36 22 16 50 2z', fill: 'bean' }, { d: 'M48 93h4v7h-4zM49 8h2v24h-2z', fill: 'extra' }], face: { x: 50, y: 60, scale: 0.9 } },
			2: { body: [{ d: 'M47 1h6v14h-6z', fill: 'extra' }, { d: 'M50 9c22 0 33 16 34 38 1 16 5 26 12 34-5 9-16 10-23 3-6 9-17 9-23 0-6 9-17 9-23 0-7 7-18 6-23-3 7-8 11-18 12-34C17 25 28 9 50 9z', fill: 'bean' }], face: { x: 50, y: 50, scale: 0.86 } },
			1: { body: [{ d: 'M14 38c0 36 20 50 36 61 16-11 36-25 36-61z', fill: 'bean' }, { d: 'M46 2h8v12c24 1 40 10 40 22 0 5-4 7-9 7H15c-5 0-9-2-9-7 0-12 16-21 40-22z', fill: 'extra' }], face: { x: 50, y: 65, scale: 0.72 } }
		},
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
	}
};
export type Theme = keyof typeof THEMES;
