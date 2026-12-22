// Draws the app icons from the bean into static/app-icons. Run again only when the icon changes: node scripts/app-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const bean = `<path fill="#B7D68A" d="M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z"/>
<path fill="none" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round" d="M39 55q11 10 22 0"/>
<g fill="#1E1E1E"><circle cx="35" cy="42" r="4"/><circle cx="65" cy="42" r="4"/></g>`;
// The bean fills 62% of the square, inside the area that Android's round crop keeps.
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#F2F3ED" d="M0 0h100v100H0z"/><g transform="translate(19 19) scale(.62)">${bean}</g></svg>`;

mkdirSync('static/app-icons', { recursive: true });
writeFileSync('static/app-icons/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${bean}</svg>`);

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
	const page = await browser.newPage({ viewport: { width: size, height: size } });
	await page.setContent(`<style>body{margin:0}svg{display:block}</style>${square}`);
	await page.screenshot({ path: `static/app-icons/${name}.png` });
}
await browser.close();
