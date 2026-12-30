// Looks at a deployed site for the pull request: opens every page in six sizes and compares the screenshots with main's.
// Usage, after a build: node scripts/preview.mjs https://the-site [https://the-screenshots-of-main]
// Fills shots/ with the pictures, index.html to browse them, and comment.md, where SHOTS stands for the address of the folder.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const [site, main] = process.argv.slice(2);
const { COMMIT = '', LINK = site, RUN = '' } = process.env; // from the workflow; LINK is the address that stays the same for the pull request

const phone = { width: 390, height: 844 };
const SIZES = {
	phone: { viewport: phone },
	dark: { viewport: phone, colorScheme: 'dark' },
	small: { viewport: { width: 320, height: 640 } },
	ipad: { viewport: { width: 744, height: 1133 } }, // an iPad mini, the narrowest one
	'ipad-wide': { viewport: { width: 1133, height: 744 } },
	desktop: { viewport: { width: 1280, height: 800 } }
};
const SCREENS = { calendar: '/', question: '/?log' };
for (const file of readdirSync('build')) // every other page of the build, so a new one is never forgotten
	if (file.endsWith('.html') && file !== 'index.html') SCREENS[file.slice(0, -5)] = `/${file.slice(0, -5)}`;
SCREENS.entry = '/entry?date=2026-12-21'; // a day with something on it

/** Runs in the page. Three weeks of days, a medication and two goals, the same every time, so there is something to see. */
const fill = () => new Promise((done, fail) => {
	const open = indexedDB.open('moodtracker');
	open.onerror = () => fail(open.error);
	open.onsuccess = () => {
		const write = open.result.transaction(['entries', 'meds', 'goals'], 'readwrite');
		write.oncomplete = () => done(open.result.close());
		write.onabort = () => fail(write.error);
		write.objectStore('meds').put({ id: 'lithium', name: 'Lithium', dose: '300 mg', perDay: 3, order: 0 });
		write.objectStore('goals').put({ id: 'hobbies.walk', times: 3, period: 'week', order: 0 });
		write.objectStore('goals').put({ id: 'weather.sunny', times: 10, period: 'month', order: 1 });
		for (let day = 1; day <= 21; day++) {
			const wave = Math.round(Math.sin(day / 3) * 2); // from -2, low, to 2, high
			write.objectStore('entries').put({
				date: `2026-12-${String(day).padStart(2, '0')}`,
				mood: 3 + wave,
				scales: { elevated: Math.max(wave, 0), depressed: Math.max(-wave, 0), irritable: 0, anxious: Math.abs(wave) },
				sleep: [{ start: '23:30', end: `0${7 - wave}:15` }],
				...(day % 2 && { exercise: [{ name: 'Running', minutes: 20 + day }] }),
				steps: 4000 + ((day * 1373) % 7000),
				meds: { lithium: { dose: '300 mg', taken: day % 5 ? 3 : 2, of: 3 } },
				icons: wave < 0 ? ['symptoms.low-energy', 'symptoms.brain-fog', 'weather.rainy'] : ['hobbies.walk', 'hobbies.music', 'weather.sunny'],
				note: day % 3 ? '' : 'Slow start, but the walk helped.',
				photos: [],
				updatedAt: 0
			});
		}
	};
});

/** Runs in the page. How much two pictures differ, and the new one faded with every difference in red. */
const compare = async (sources) => {
	const [before, after] = await Promise.all(sources.map(async (src) => {
		const image = Object.assign(new Image(), { src });
		await image.decode();
		return image;
	}));
	const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(before.width, after.width), height: Math.max(before.height, after.height) });
	const context = canvas.getContext('2d', { willReadFrequently: true });
	const [a, b] = [before, after].map((image) => {
		context.clearRect(0, 0, canvas.width, canvas.height);
		context.drawImage(image, 0, 0);
		return context.getImageData(0, 0, canvas.width, canvas.height);
	});
	let different = 0;
	for (let i = 0; i < b.data.length; i += 4) {
		const far = [0, 1, 2, 3].some((channel) => Math.abs(a.data[i + channel] - b.data[i + channel]) > 24);
		if (far) different++;
		b.data.set(far ? [225, 29, 72, 255] : [0, 1, 2].map((channel) => 191 + b.data[i + channel] / 4), i);
	}
	context.putImageData(b, 0, 0);
	return { share: different / (canvas.width * canvas.height), picture: canvas.toDataURL().split(',')[1] };
};

rmSync('shots', { recursive: true, force: true });
for (const folder of ['shots/before', 'shots/difference']) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }); // the same browser as the tests; GitHub's machines have it

const FIRST = 'welcome'; // only shows while there are no days

const errors = [];
await Promise.all(Object.entries(SIZES).map(async ([size, options]) => {
	const context = await browser.newContext({ ...options, locale: 'en-US', timezoneId: 'Asia/Jakarta', reducedMotion: 'reduce', serviceWorkers: 'block' });
	// Screenshot fixtures always represent a signed-out journal and never contact production account data.
	await context.route('**/api/session', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"account":null}' }));
	await context.clock.setFixedTime(new Date('2026-12-22T10:00:00+07:00'));
	const page = await context.newPage();
	let where = `${FIRST}, ${size}`;
	page.on('pageerror', (error) => errors.push(`${where}: ${error.message}`));
	page.on('console', (message) => { if (message.type() === 'error') errors.push(`${where}: ${message.text()}`); });
	const shoot = async (screen, path) => {
		where = `${screen}, ${size}`;
		await page.goto(site + path, { waitUntil: 'networkidle' });
		await page.addStyleTag({ content: 'body { font-family: Roboto, system-ui }' }); // as on Android; the font of GitHub's machines is wider and breaks labels
		// Right after a deploy a picture can take longer than the page.
		await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth), null, { timeout: 15_000 }).catch(() => {});
		// The host answers a missing file with the calendar page, so a broken picture gives no other sign.
		for (const src of await page.evaluate(() => [...document.images].filter((image) => !image.naturalWidth).map((image) => image.src))) errors.push(`${where}: no picture at ${src}`);
		// The window grows to the page, because in a picture of a longer page the Done button would cover the middle.
		await page.setViewportSize({ ...options.viewport, height: await page.evaluate(() => document.documentElement.scrollHeight) });
		await page.screenshot({ path: `shots/${screen}-${size}.png` });
		await page.setViewportSize(options.viewport);
	};
	await shoot(FIRST, SCREENS[FIRST]);
	await page.evaluate(fill);
	for (const [screen, path] of Object.entries(SCREENS)) if (screen !== FIRST) await shoot(screen, path);
	await context.close();
}));

const fromMain = async (path) => { const answer = main && (await fetch(`${main}/${path}`)); return answer?.ok ? Buffer.from(await answer.arrayBuffer()) : undefined; };
const changes = [];
const page = await browser.newPage();
const mainSize = await fromMain('size.txt');
const hasMain = !!mainSize;
if (hasMain) for (const screen of Object.keys(SCREENS)) for (const size of Object.keys(SIZES)) {
	const file = `${screen}-${size}.png`;
	const before = await fromMain(file);
	if (!before) { changes.push({ screen, size, file }); continue; }
	const { share, picture } = await page.evaluate(compare, [before, readFileSync(`shots/${file}`)].map((png) => `data:image/png;base64,${png.toString('base64')}`));
	if (share < 0.0005) continue; // less than 0.05% is noise
	writeFileSync(`shots/before/${file}`, before);
	writeFileSync(`shots/difference/${file}`, Buffer.from(picture, 'base64'));
	changes.push({ screen, size, file, share });
}
await browser.close();

/** What a phone downloads to work offline: text is sent compressed, pictures as they are. */
const bytes = readdirSync('build', { recursive: true, withFileTypes: true })
	.filter((file) => file.isFile())
	.map((file) => readFileSync(`${file.parentPath}/${file.name}`))
	.reduce((sum, data) => sum + Math.min(data.length, gzipSync(data).length), 0);
const growth = hasMain ? bytes - Number(mainSize) : 0;
writeFileSync('shots/size.txt', String(bytes));

const kb = (n) => `${(n / 1000).toFixed(1)} KB`;
const picture = (path, width = 220) => `<img src="SHOTS/${path}" width="${width}">`;
const title = (screen) => screen[0].toUpperCase() + screen.slice(1);
const wide = (size) => ({ desktop: 420, 'ipad-wide': 420, ipad: 300 })[size] ?? 220;

writeFileSync('shots/comment.md', [
	'### 🚀 Preview',
	`**Open it:** ${LINK}`,
	'',
	[
		errors.length ? `❌ ${errors.length} errors` : `✅ ${Object.keys(SCREENS).length} screens in ${Object.keys(SIZES).length} sizes, no errors`,
		`📦 ${kb(bytes)} to download${Math.abs(growth) >= 100 ? ` (${growth > 0 ? '+' : '−'}${kb(Math.abs(growth))})` : ''}`
	].join(' · '),
	'',
	...(errors.length ? ['```', ...errors.slice(0, 20), '```', ''] : []),
	...(!hasMain ? ['Nothing to compare with yet: `main` has no screenshots.', '']
		: !changes.length ? ['✅ **Looks the same as `main`**', '']
		: [
			'<details open>', `<summary>🔍 <b>Different from <code>main</code></b> (${changes.length})</summary>`, '',
			'| Screen | Before | After | Difference |', '| --- | --- | --- | --- |',
			...changes.map(({ screen, size, file, share }) => share === undefined
				? `| ${title(screen)}<br><sub>${size}, new</sub> | | ${picture(file, wide(size))} | |`
				: `| ${title(screen)}<br><sub>${size}, ${(share * 100).toFixed(1)}%</sub> | ${picture(`before/${file}`, wide(size))} | ${picture(file, wide(size))} | ${picture(`difference/${file}`, wide(size))} |`),
			'', '</details>', ''
		]),
	'<details>', '<summary>📸 <b>All screens</b></summary>', '',
	'| Screen | Phone | Phone, dark | iPad |', '| --- | --- | --- | --- |',
	...Object.keys(SCREENS).map((screen) => `| ${title(screen)} | ${picture(`${screen}-phone.png`)} | ${picture(`${screen}-dark.png`)} | ${picture(`${screen}-ipad.png`, wide('ipad'))} |`),
	'', '[See every size](SHOTS)', '', '</details>', '',
	'<sub>Opened this preview before? Close it and open it again: the app shows the version it saved for offline use first.</sub>',
	'',
	`<sub>Commit ${COMMIT.slice(0, 7)} · [workflow run](${RUN})</sub>`
].join('\n'));

writeFileSync('shots/index.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>moodtracker screenshots</title>
<style>:root { color-scheme: light dark } body { font: 15px system-ui; margin: 20px } div { display: flex; gap: 16px; align-items: start; overflow-x: auto } img { display: block; max-width: 420px; border: 1px solid #8884; border-radius: 8px }</style>
${Object.keys(SCREENS).map((screen) => `<h2>${title(screen)}</h2><div>${Object.keys(SIZES).map((size) => `<figure style="margin:0"><figcaption>${size}${changes.some((c) => c.screen === screen && c.size === size) ? ' 🔍' : ''}</figcaption><a href="${screen}-${size}.png"><img src="${screen}-${size}.png" alt="${title(screen)}, ${size}"></a></figure>`).join('')}</div>`).join('\n')}`);
writeFileSync('shots/404.html', 'Not found'); // or the host answers every unknown address with the page above

console.log(`${Object.keys(SCREENS).length * Object.keys(SIZES).length} screenshots, ${hasMain ? `${changes.length} different from main` : 'nothing to compare with'}, ${errors.length} errors`);
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
