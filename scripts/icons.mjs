// Copies the pictures the app uses into static/icons. Run once after changing seed.ts: node scripts/icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import data from '@iconify-json/fluent-emoji-flat/icons.json' with { type: 'json' };
import { EXTRA_IMAGES, seedBlocks } from '../src/lib/seed.ts';

const names = [...new Set([...seedBlocks.flatMap((b) => b.icons.map((i) => i.image)), 'pill', ...EXTRA_IMAGES])];
const missing = names.filter((name) => !data.icons[name]);
if (missing.length) throw new Error(`Not in fluent-emoji-flat: ${missing.join(', ')}`);

mkdirSync('static/icons', { recursive: true });
for (const name of names)
	writeFileSync(`static/icons/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${data.icons[name].body}</svg>`);
console.log(`${names.length} icons`);
