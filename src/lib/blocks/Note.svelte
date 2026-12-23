<script lang="ts">
	import { flushSync } from 'svelte';
	import Tags from '#lib/blocks/Tags.svelte';
	import { shortDate } from '#lib/dates.ts';
	import type { Block } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { LEVELS } from '#lib/levels.ts';
	import Markdown from '#lib/Markdown.svelte';
	import { wordCount } from '#lib/markdown.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { duration, sleepMinutes } from '#lib/stats.ts';
	import { entries, saveEntry, store } from '#lib/store.svelte.ts';
	import { inEvery, t, type Text } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const QUESTIONS: Text[] = [
		'What changed my mood or energy today?',
		'What helped me today, even a little?',
		'What do I want to tell my doctor next time?',
		'Has my sleep, stress or routine changed lately?',
		'What feels heavy right now, and what can I handle?',
		'When did I feel calm or like myself today?'
	];
	const entry = $derived(entries.get(date));
	const note = $derived(entry?.note ?? '');
	const words = $derived(wordCount(note));
	const poles = $derived(store.scales.flatMap(({ id, name, colour }) => {
		const level = entry?.scales[id];
		return (id === 'elevated' || id === 'depressed') && level !== undefined ? { id, colour, level, arrow: id === 'elevated' ? '↑' : '↓', text: `${name} ${t(LEVELS[level]).toLowerCase()}` } : [];
	}));
	const slept = $derived(entry?.sleep && duration(sleepMinutes(entry.sleep)));

	let asking = $state(false);
	let reading = $state(false);
	const preview = $derived(reading && !!(note.trim() || entry?.title?.trim()));
	let field = $state<HTMLTextAreaElement>();

	function write() {
		asking = reading = false;
		flushSync(); // iPhones open the keyboard only when the focus moves during the tap itself
		field!.focus();
		field!.setSelectionRange(field!.value.length, field!.value.length);
	}
	/** Puts the question below what is already written, with the cursor on the next line. It takes the place of one that has no answer yet. */
	function ask(question: string) {
		saveEntry(date, (e) => {
			const lines = e.note.trimEnd().split('\n');
			if (QUESTIONS.flatMap(inEvery).some((other) => `> ${other}` === lines.at(-1))) lines.pop();
			const before = lines.join('\n').trimEnd();
			e.note = `${before}${before && '\n\n'}> ${question}\n`;
		});
		write();
	}
	function shortcut(e: KeyboardEvent) {
		if (e.key.toLowerCase() !== 'j' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
		if ((e.target as Element).matches?.('textarea, input:not([type="radio"], [type="checkbox"])')) return;
		e.preventDefault(); // or the j lands in the note
		write();
	}
</script>

<svelte:window onkeydown={shortcut} />

<section class="card">
	<div class="title"><h2>{block.name}</h2><small class="key">{t('Press J to write')}</small></div>
	<div class="about">
		<b>{shortDate(date)}</b>
		{#if poles.length || slept}
			<span role="img" aria-label={[...poles.map(({ text }) => text), ...(slept ? [`${t('Sleep')} ${slept}`] : [])].join(', ')}>
				{#each poles as { id, colour, level, arrow } (id)}<span><i class="dot" style:background="var(--{colour}-2)"></i>{arrow} {level}</span>{/each}
				{#if slept}<span>{slept}</span>{/if}
			</span>
		{/if}
	</div>
	<div class="tools">
		<button aria-expanded={asking} onclick={() => (asking = !asking)}><Glyph name="bulb" size={17} />{t('Need an idea?')}</button>
		<button aria-label={t('Font: {name}', { name: settings.noteFont === 'serif' ? 'Serif' : 'Sans' })} onclick={() => { settings.noteFont = settings.noteFont === 'serif' ? 'sans' : 'serif'; }}><Glyph name="letter" size={17} />{settings.noteFont === 'serif' ? 'Serif' : 'Sans'}</button>
		<button aria-pressed={preview} disabled={!preview && !note.trim() && !entry?.title?.trim()} onclick={() => { reading = !preview; asking = false; }}><Glyph name="eye" size={17} />{t('Preview')}</button>
	</div>
	{#if asking}
		<div class="questions">{#each QUESTIONS as question (question)}<button onclick={() => ask(t(question))}>{t(question)}</button>{/each}</div>
	{/if}

	<div class={['paper', settings.noteFont, { preview }]}>
		{#if preview}
			{#if entry?.title?.trim()}<h3>{entry.title}</h3>{/if}
			<Markdown {note} />
		{:else}
			<input
				aria-label={t('Title (optional)')} placeholder={t('Title (optional)')} maxlength="100" autocomplete="off" enterkeyhint="next" value={entry?.title ?? ''}
				oninput={({ currentTarget: { value } }) => saveEntry(date, (e) => { if (value) e.title = value; else delete e.title; })}
				onkeydown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); field!.focus(); } }}
			/>
			<textarea
				bind:this={field}
				rows="3" aria-label={block.name} placeholder={t('Anything you want to remember?')} value={note}
				oninput={({ currentTarget: { value } }) => saveEntry(date, (e) => { e.note = value; })}
			></textarea>
		{/if}
	</div>

	<Tags {date} />
	{#if words || entry?.title?.trim()}
		<footer>
			<span>{t(words === 1 ? '{n} word' : '{n} words', { n: words })}</span>
			<span class={{ saved: !store.saveFailed }}>{#if store.saveFailed}{t('Not saved yet')}{:else}<Glyph name="tick" size={16} />{t('Saved on this device')}{/if}</span>
		</footer>
	{/if}
</section>

<style>
	small { color: var(--muted); font-size: 0.78rem; }
	@media (pointer: coarse) { .key { display: none; } } /* phones have no key to press */

	.about { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 26px; margin-top: 4px; font-size: 0.81rem; }
	.about b { font-weight: 600; }
	.about > span { display: inline-flex; gap: 10px; padding: 3px 10px; border-radius: 99px; background: var(--tile); color: var(--muted); font-size: 0.75rem; }
	.about span span { display: inline-flex; align-items: center; gap: 5px; }

	.tools { display: flex; flex-wrap: wrap; gap: 0 4px; margin: 4px -8px 0; }
	.tools button { display: inline-flex; align-items: center; gap: 5px; min-height: 44px; padding: 0 8px; border: 0; border-radius: 10px; background: none; color: var(--muted); font-size: 0.81rem; font-weight: 550; }
	.tools button:disabled { opacity: 0.5; cursor: default; }
	.tools :is([aria-expanded='true'], [aria-pressed='true']) { background: var(--soft); color: var(--soft-text); }
	.questions { display: grid; justify-items: start; gap: 8px; margin: 8px 0 4px; }
	.questions button { min-height: 44px; padding: 8px 16px; border: 0; border-radius: 22px; background: var(--soft); color: var(--soft-text); font-size: 0.875rem; font-weight: 550; line-height: 1.3; text-align: start; }

	.paper { margin-top: 6px; border: 1px solid var(--line); border-radius: 10px; background: var(--inset); line-height: 1.45; }
	.paper:has(:focus) { outline: 2px solid var(--accent-text); outline-offset: -1px; }
	.serif { font-family: Georgia, 'Noto Serif', serif; }
	.preview { min-height: calc(3lh + 22px); padding: 12px; }
	h3 { margin: 0 0 8px; font-size: 1.13rem; font-weight: 650; overflow-wrap: anywhere; }
	input, textarea { display: block; width: 100%; border: 0; outline: none; background: none; }
	input { min-height: 44px; padding: 4px 12px 0; font-size: 1.13rem; font-weight: 650; }
	/* Grows with the text. Browsers that can't do that keep three rows and scroll. */
	textarea { min-height: calc(3lh + 16px); padding: 4px 12px 12px; line-height: inherit; resize: none; field-sizing: content; }

	footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; margin-top: 4px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--muted); font-size: 0.78rem; }
	footer span { display: inline-flex; align-items: center; gap: 4px; }
	.saved { color: var(--accent-text); }
</style>
