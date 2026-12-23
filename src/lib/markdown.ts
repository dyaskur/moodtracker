/** The part of Markdown that helps in a journal: # headings, > quotes, lists, **bold** and *italic*. */
export type Piece = { text: string; mark?: 'bold' | 'italic' };
export interface Part {
	kind: 'text' | 'heading' | 'quote' | 'list' | 'numbers';
	lines: Piece[][];
	start?: number; // of 'numbers'
}

const LINES: [Part['kind'], RegExp][] = [['heading', /^#{1,3}\s+(?=\S)/], ['quote', /^>\s*/], ['list', /^[-*]\s+(?=\S)/], ['numbers', /^\d{1,3}\.\s+(?=\S)/]];
const MARKS = /\*\*([^\s*](?:[^*]*[^\s*])?)\*\*|\*([^\s*](?:[^*]*[^\s*])?)\*/g;

function read(line: string) {
	const [kind, sign] = LINES.find(([, sign]) => sign.test(line)) ?? (['text', /^/] as const);
	return { kind, text: line.replace(sign, '') };
}

function pieces(line: string) {
	const list: Piece[] = [];
	let from = 0;
	for (const { index, 0: whole, 1: bold, 2: italic } of line.matchAll(MARKS)) {
		if (index > from) list.push({ text: line.slice(from, index) });
		list.push(bold ? { text: bold, mark: 'bold' } : { text: italic, mark: 'italic' });
		from = index + whole.length;
	}
	if (from < line.length) list.push({ text: line.slice(from) });
	return list;
}

/** Lines of one kind that follow each other are one part, and every line break stays. */
export function parts(note: string) {
	const list: Part[] = [];
	let last: Part | undefined;
	for (const line of note.split('\n')) {
		if (!line.trim()) {
			last = undefined;
			continue;
		}
		const { kind, text } = read(line);
		if (last?.kind !== kind) {
			last = { kind, lines: [], ...(kind === 'numbers' && { start: parseInt(line) }) };
			list.push(last);
		}
		last.lines.push(pieces(text));
	}
	return list;
}

/** The note without its signs, for a day card. */
export const plain = (note: string) =>
	note.split('\n').map((line) => {
		const { kind, text } = read(line);
		return (kind === 'list' ? '• ' : kind === 'numbers' ? `${parseInt(line)}. ` : '') + text.replace(MARKS, '$1$2');
	}).join('\n').trim();

/** A lone sign, such as the > of a quote or the 1. of a list, is no word. */
export const wordCount = (note: string) => note.split('\n').map((line) => read(line).text).join('\n').match(/[^\s\p{P}\p{S}]\S*/gu)?.length ?? 0;
