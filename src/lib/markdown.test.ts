import { expect, test } from 'vitest';
import { parts, plain, wordCount } from './markdown.ts';

const note = '# Tuesday\n> What helped?\nA **long** walk,\nand *tea*.\n\n- one\n* two\n2. three\n3. four';

test('a note is read as headings, quotes, lists and marks', () => {
	expect(parts(note)).toEqual([
		{ kind: 'heading', lines: [[{ text: 'Tuesday' }]] },
		{ kind: 'quote', lines: [[{ text: 'What helped?' }]] },
		{ kind: 'text', lines: [[{ text: 'A ' }, { text: 'long', mark: 'bold' }, { text: ' walk,' }], [{ text: 'and ' }, { text: 'tea', mark: 'italic' }, { text: '.' }]] },
		{ kind: 'list', lines: [[{ text: 'one' }], [{ text: 'two' }]] },
		{ kind: 'numbers', start: 2, lines: [[{ text: 'three' }], [{ text: 'four' }]] }
	]);
	expect(plain(note)).toBe('Tuesday\nWhat helped?\nA long walk,\nand tea.\n\n• one\n• two\n2. three\n3. four');
});

test('signs that are no Markdown stay as they were typed', () => {
	for (const text of ['3 * 4 * 5', '** so **', '-5 degrees', '#work', '**', '2026. A good year', '<b>hi</b>']) {
		expect(plain(text)).toBe(text);
		expect(parts(text)).toEqual([{ kind: 'text', lines: [[{ text }]] }]);
	}
});

test('words are counted without lone signs', () => {
	expect(wordCount("> What's new, at 7:30?\n- well-known *thing* & more")).toBe(7);
	expect(wordCount('Ran 5 km\n1. one\n2. two')).toBe(5); // the numbers of a list are signs too
	expect(wordCount(' \n> ')).toBe(0);
});
