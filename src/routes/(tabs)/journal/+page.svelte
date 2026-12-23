<script module lang="ts">
	// Kept while the app is open, so coming back from an entry finds the same list, long enough to be at the same place.
	const STEP = 30;
	let query = $state('');
	let shown = $state(STEP);
</script>

<script lang="ts">
	import { navigating } from '$app/state';
	import { dayCount, monthName } from '#lib/dates.ts';
	import DayCard from '#lib/DayCard.svelte';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { plain } from '#lib/markdown.ts';
	import { entries, store } from '#lib/store.svelte.ts';
	import { named, t } from '#lib/text.ts';

	if (navigating.type !== 'popstate') shown = STEP; // the tab bar opens the top of the list, and a long one opens slowly

	const days = $derived([...entries.values()].sort((a, b) => (a.date < b.date ? 1 : -1)));
	/** What the search looks through. It is made once per day and not once per letter, so typing stays smooth with years of days. */
	const texts = $derived.by(() => {
		const meds = new Map(store.meds.map((med) => [med.id, med.name]));
		return days.map((day) =>
			[day.title, day.note, plain(day.note), ...(day.tags ?? []).map((tag) => `#${tag}`), ...day.icons.map((id) => store.icons.get(id)?.label), ...Object.keys(day.meds ?? {}).map((id) => meds.get(id)), ...(day.exercise ?? []).map(({ name }) => named(name))].join('\n').toLowerCase()
		);
	});
	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
	const found = $derived(words.length ? days.filter((_, i) => words.every((word) => texts[i].includes(word))) : days);
	const months = $derived(Object.entries(Object.groupBy(found.slice(0, shown), (day) => day.date.slice(0, 7))));

	let search: HTMLInputElement;
	function clear() {
		query = '';
		shown = STEP;
		search.focus();
	}

	/** Adds more cards shortly before the end of the list comes into view. */
	function more(end: HTMLElement) {
		const observer = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) shown += STEP; }, { rootMargin: '600px' });
		observer.observe(end);
		return () => observer.disconnect();
	}
</script>

<Header>{t('Journal')}</Header>

<div class="field">
	<Glyph name="search" />
	<input
		bind:this={search} bind:value={query} oninput={() => (shown = STEP)}
		type="search" aria-label={t('Search notes and icons')} placeholder={t('Search notes and icons')} enterkeyhint="search"
		onkeydown={(e) => { if (e.key === 'Enter') search.blur(); }}
	/>
	{#if query}<button class="clear" aria-label={t('Clear the search')} onclick={clear}><Glyph name="close" /></button>{/if}
</div>

<p role="status" class={found.length ? 'count' : 'empty'}>
	{#if !found.length}{words.length ? t("No days match '{query}'.", { query: query.trim() }) : t('Your days will show here.')}
	{:else if words.length}{dayCount(found.length)}{/if}
</p>

{#each months as [month, days = []] (month)}
	<section>
		<h2>{monthName(`${month}-01`)}</h2>
		{#each days as entry (entry.date)}<DayCard {entry} />{/each}
	</section>
{/each}
{#if found.length > shown}{#key shown}<div {@attach more}></div>{/key}{/if}

<style>
	.field { gap: 8px; margin-top: 8px; padding-right: 0; border-radius: 14px; background: var(--card); color: var(--muted); }
	input { flex: 1; min-width: 0; color: var(--text); }
	input::-webkit-search-cancel-button { display: none; } /* missing in Firefox and on many iPhones, so .clear replaces it everywhere */
	.count { margin: 12px 4px 0; color: var(--muted); font-size: 0.81rem; }
	.count:empty { margin: 0; }
	section { margin-top: 8px; }
	h2 { position: sticky; top: env(safe-area-inset-top); z-index: 1; margin: 0 0 -8px; padding: 10px 4px 8px; background: var(--bg); font-size: 0.94rem; font-weight: 650; }
</style>
