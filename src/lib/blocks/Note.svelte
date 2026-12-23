<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();
</script>

<section class="card">
	<div class="title"><h2>{block.name}</h2></div>
	<textarea
		class="field" rows="3" aria-label={block.name} placeholder={t('Anything you want to remember?')}
		value={entries.get(date)?.note ?? ''}
		oninput={(e) => saveEntry(date, (entry) => { entry.note = e.currentTarget.value; })}
	></textarea>
</section>

<style>
	/* Grows with the text. Browsers that can't do that keep three rows and scroll. */
	textarea { display: block; width: 100%; min-height: calc(3lh + 22px); margin-top: 10px; padding: 10px 12px; line-height: 1.45; resize: none; field-sizing: content; }
</style>
