import { daysOf, monthName, weekdays } from './dates.ts';
import type { Mood } from './db.ts';
import { settings } from './settings.svelte.ts';
import { entries, store } from './store.svelte.ts';
import { FACES, themeOf, type Shape } from './themes.ts';

const WIDTH = 480;
const HEIGHT = 660;
const SCALE = 2.25; // 1080 by 1485 pixels

/** Reads colours the way the page shows them now, dark mode and theme included: a canvas knows neither var() nor light-dark(). */
function readColours() {
	const probe = document.createElement('i');
	if (themeOf(settings.beans).scenery) probe.className = 'backdrop'; // app.css has other greys in front of a scenery
	probe.style.transition = 'none'; // with 'reduce motion' everything has a tiny transition, and the colour read would be the one before
	document.body.append(probe);
	const colour = (css: string) => {
		probe.style.color = css;
		return getComputedStyle(probe).color;
	};
	return { colour, done: () => probe.remove() };
}

/** The month as beans, to share. Only moods are on it, no icons and no notes. */
export async function monthPicture(month: string) {
	const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH * SCALE, height: HEIGHT * SCALE });
	const context = canvas.getContext('2d')!;
	context.scale(SCALE, SCALE);
	const { colour, done } = readColours();
	const { looks, faces, scenery } = themeOf(settings.beans);

	const fill = (css: string, path: Path2D) => {
		context.fillStyle = colour(css);
		context.fill(path);
	};
	const text = (words: string, x: number, y: number, font: string, css: string) => {
		context.font = `${font} system-ui, sans-serif`;
		context.fillStyle = colour(css);
		context.textAlign = 'center';
		context.fillText(words, x, y);
	};
	const bean = (mood: Mood, x: number, y: number, width: number) => {
		const paints: Record<string, string> = { bean: `var(--mood-${mood})`, extra: `var(--extra-${mood})`, ink: 'var(--ink)', tear: '#cfe6f7' };
		const paint = (name: string) => paints[name] ?? name;
		const draw = (shapes: Shape[]) => {
			for (const shape of shapes) {
				if (shape.fill) fill(paint(shape.fill), new Path2D(shape.d));
				if (!shape.line) continue;
				Object.assign(context, { strokeStyle: colour(paint(shape.line)), lineWidth: shape.width ?? 4.5, lineCap: 'round', lineJoin: 'round' });
				context.stroke(new Path2D(shape.d));
			}
		};
		context.save();
		context.translate(x - width / 2, y - width / 2);
		context.scale(width / 100, width / 100);
		draw(looks[mood]);
		const face = faces?.[mood];
		if (face) {
			context.translate(face.x, face.y);
			context.scale(face.scale, face.scale);
			context.translate(-50, -50);
			draw(FACES[mood]);
		}
		context.restore();
	};

	fill('var(--bg)', new Path2D(`M0 0h${WIDTH}v${HEIGHT}H0z`));
	if (scenery) {
		const sky = context.createLinearGradient(0, 40, 0, HEIGHT);
		sky.addColorStop(0, colour('var(--bg)'));
		sky.addColorStop(1, colour(scenery.sky));
		context.fillStyle = sky;
		context.fillRect(0, 0, WIDTH, HEIGHT);
		context.save();
		context.translate(0, HEIGHT - 240);
		for (const { d, fill: css } of scenery.shapes) fill(css, new Path2D(d));
		context.restore();
	}

	text(monthName(`${month}-01`), WIDTH / 2, 50, '650 23px', 'var(--text)');
	const column = (i: number) => 24 + (432 / 7) * (i + 0.5);
	for (let i = 0; i < 7; i++) text(weekdays(settings.weekStart)[i], column(i), 88, '13px', 'var(--muted)');

	const days = daysOf(month);
	const [year, index] = month.split('-').map(Number);
	const blanks = (new Date(year, index - 1, 1).getDay() - settings.weekStart + 7) % 7;
	const counts: Record<number, number> = {};
	for (const [i, day] of days.entries()) {
		const x = column((blanks + i) % 7);
		const y = 126 + Math.floor((blanks + i) / 7) * 74;
		const mood = entries.get(day)?.mood;
		context.globalAlpha = day > store.today ? 0.55 : 1;
		if (mood) {
			bean(mood, x, y, 48);
			counts[mood] = (counts[mood] ?? 0) + 1;
		} else fill('var(--day-empty)', new Path2D(`M${x - 23} ${y}a23 23 0 1 0 46 0 23 23 0 1 0-46 0z`));
		text(`${i + 1}`, x, y + 41, '500 12px', 'var(--muted)');
	}
	context.globalAlpha = 1;

	// How often each mood came up
	const box = new Path2D();
	box.roundRect(60, 584, 360, 52, 26);
	fill('var(--card)', box);
	for (const [i, mood] of ([5, 4, 3, 2, 1] as const).entries()) {
		bean(mood, 94 + i * 68, 610, 30);
		text(`${counts[mood] ?? 0}`, 122 + i * 68, 615, '600 15px', 'var(--text)');
	}
	done();

	const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
	if (!png) throw new Error('The browser could not make the picture.');
	return new File([png], `moodtracker-${month}.png`, { type: 'image/png' });
}
