// Draws every app icon, start screen and widget picture from the stars in src/lib/themes.ts. Run again only when one of them changes: node scripts/app-icons.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FACES, THEMES } from '../src/lib/themes.ts';

const { looks, faces } = THEMES.stars;
const css = readFileSync('src/app.css', 'utf8');
const colours = /\[data-beans='stars'\] \{([^}]*)\}/.exec(css)[1];
const colourOf = (mood) => new RegExp(`--mood-${mood}: (#\\w+)`).exec(colours)[1];
const NIGHT = '#2c2f63';
const PAPER = '#f4f4fb';

function star(mood, bean = colourOf(mood)) {
	const paint = (name) => ({ bean, ink: '#1e1e1e', tear: '#cfe6f7' })[name] ?? name ?? 'none';
	const draw = (shapes) => shapes.map(({ d, fill, line, width = 4.5 }) => `<path d="${d}" fill="${paint(fill)}"${line ? ` stroke="${paint(line)}" stroke-width="${width}"` : ''}/>`).join('');
	const { x, y, scale } = faces[mood];
	return `<g stroke-linecap="round" stroke-linejoin="round">${draw(looks[mood])}<g transform="translate(${x} ${y}) scale(${scale}) translate(-50 -50)">${draw(FACES[mood])}</g></g>`;
}
const svg = (inside, width = 100, height = width) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${inside}</svg>`;
/** The star in the middle of a square of 100, `part` of it wide. */
const middle = (part, mood = 4, colour = '#ffd45c') => `<g transform="translate(${50 - part / 2} ${50 - part / 2}) scale(${part / 100})">${star(mood, colour)}</g>`;
const back = (colour, shape = '<path d="M0 0h100v100H0z"/>') => `<g fill="${colour}">${shape}</g>`;

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
async function png(path, picture, width, height = width) {
	const page = await browser.newPage({ viewport: { width, height } });
	await page.setContent(`<style>body{margin:0}svg{display:block;width:${width}px;height:${height}px}</style>${picture}`);
	await page.screenshot({ path, omitBackground: true });
	await page.close();
}

// The website. The star fills three quarters of the square, inside the area that Android's round crop keeps.
mkdirSync('static/app-icons', { recursive: true });
const rounded = '<rect width="100" height="100" rx="24"/>';
writeFileSync('static/app-icons/icon.svg', svg(back(NIGHT, rounded) + middle(86)));
const icon = svg(back(NIGHT) + middle(80));
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) await png(`static/app-icons/${name}.png`, icon, size);

// Android
const res = 'android/app/src/main/res';
for (const [density, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
	await png(`${res}/mipmap-${density}/ic_launcher.png`, svg(back(NIGHT, rounded) + middle(86)), 48 * scale);
	await png(`${res}/mipmap-${density}/ic_launcher_round.png`, svg(back(NIGHT, '<circle cx="50" cy="50" r="50"/>') + middle(80)), 48 * scale);
	await png(`${res}/mipmap-${density}/ic_launcher_foreground.png`, svg(middle(56)), 108 * scale); // the phone shows the middle two thirds
}
const splash = svg(back(NIGHT) + middle(26));
await png(`${res}/drawable/splash.png`, splash, 1024);
for (const way of ['land', 'port']) for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) copyFileSync(`${res}/drawable/splash.png`, `${res}/drawable-${way}-${density}/splash.png`);
const row = [5, 4, 3, 2, 1].map((mood, i) => `<g transform="translate(${36 + i * 140} 131) scale(1.28)">${star(mood)}</g>`).join('');
await png(`${res}/drawable-nodpi/widget_preview.png`, svg(`<rect width="760" height="390" rx="64" fill="${PAPER}"/>${row}`, 760, 390), 760, 390);
const check = `<g transform="translate(66 62) scale(.68)">${star(5)}</g><text x="100" y="146" text-anchor="middle" font-family="Roboto, sans-serif" font-size="18" fill="#ffd45c">Check in</text>`;
await png('android/wear/src/main/res/drawable/checkin_preview.png', svg(`<path d="M0 0h200v200H0z"/>${check}`, 200), 400);
await png('android/wear/src/main/res/drawable-round/checkin_preview.png', svg(`<circle cx="100" cy="100" r="100"/>${check}`, 200), 400);

// The five moods, for the widgets and the watch
for (const mood of [1, 2, 3, 4, 5]) {
	await png(`android/shared/res/drawable-nodpi/bean${mood}.png`, svg(star(mood)), 180);
	copyFileSync(`android/shared/res/drawable-nodpi/bean${mood}.png`, `ios/App/MoodWidget/bean${mood}.png`);
}

// iPhone and iPad
const assets = 'ios/App/App/Assets.xcassets';
await png(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`, icon, 1024);
await png(`${assets}/Splash.imageset/splash-2732x2732.png`, splash, 2732);
for (const copy of [1, 2]) copyFileSync(`${assets}/Splash.imageset/splash-2732x2732.png`, `${assets}/Splash.imageset/splash-2732x2732-${copy}.png`);
await browser.close();
