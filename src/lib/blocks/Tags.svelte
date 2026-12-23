<script lang="ts">
	import { flushSync } from 'svelte';
	import Glyph from '#lib/Glyph.svelte';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	let { date }: { date: string } = $props();

	const tags = $derived(entries.get(date)?.tags ?? []);
	const known = $derived([...new Set([...entries.values()].flatMap((day) => day.tags ?? []))].sort());
	let typing = $state(false);
	let input = $state<HTMLInputElement>();

	function open() {
		typing = true;
		flushSync(); // iPhones open the keyboard only when the focus moves during the tap itself
		input!.focus();
	}
	/** Adds what is typed. A tag that was used before keeps its capitals, so 'Work' and 'work' stay one tag. */
	function add() {
		const text = input!.value.replace(/[#,]/g, ' ').trim().replace(/\s+/g, ' ');
		input!.value = '';
		const same = (tag: string) => tag.toLowerCase() === text.toLowerCase();
		if (text && !tags.some(same)) saveEntry(date, (e) => { e.tags = [...(e.tags ?? []), known.find(same) ?? text]; });
	}
	const remove = (tag: string) => saveEntry(date, (e) => {
		e.tags = e.tags?.filter((other) => other !== tag);
		if (!e.tags?.length) delete e.tags;
	});
</script>

<div>
	{#each tags as tag (tag)}
		<span>#{tag}<button aria-label={t('Remove {name}', { name: tag })} onclick={() => remove(tag)}><Glyph name="close" size={14} /></button></span>
	{/each}
	{#if typing}
		<form onsubmit={(e) => { e.preventDefault(); add(); }}>
			<input
				bind:this={input} aria-label={t('New tag')} placeholder={t('New tag')} list="tags" maxlength="30" autocomplete="off" autocapitalize="none" enterkeyhint="done"
				oninput={(e) => { if (e.currentTarget.value.includes(',')) add(); }}
				onblur={() => { add(); typing = false; }}
			/>
			<datalist id="tags">{#each known.filter((tag) => !tags.includes(tag)) as tag (tag)}<option value={tag}></option>{/each}</datalist>
		</form>
	{:else}
		<button class="text" onclick={open}>{t('+ Add tag')}</button>
	{/if}
</div>

<style>
	div { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 8px; margin-top: 10px; }
	span { display: inline-flex; align-items: center; min-width: 0; padding-left: 12px; border-radius: 99px; background: var(--soft); color: var(--soft-text); font-size: 0.81rem; font-weight: 550; line-height: 1.2; overflow-wrap: anywhere; }
	span button { position: relative; display: grid; flex: none; place-items: center; width: 34px; height: 32px; padding: 0; border: 0; background: none; color: inherit; }
	span button::after { content: ''; position: absolute; inset: -6px 0; } /* 44 px to tap */
	form { flex: 0 1 9rem; min-width: 0; }
	input { width: 100%; min-height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 99px; outline-offset: -1px; background: var(--inset); font-size: 1rem; } /* below 16 px, iPhones zoom in */
	div > :is(form, .text) { min-height: 44px; margin-block: -6px; } /* as high as a tag, with 44 px to tap */
	form { display: grid; align-items: center; }
</style>
