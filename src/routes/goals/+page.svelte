<script lang="ts">
	import type { Goal } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import { MOST, often } from '#lib/goals.ts';
	import Header from '#lib/Header.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { saveGoals, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';

	const taken = $derived(new Set(store.goals.map(({ id }) => id)));
	/** What a new goal can be about. Nobody aims for a symptom. */
	const free = $derived(store.blocks.filter((b) => !b.hidden && b.id !== 'symptoms').flatMap((b) => {
		const icons = b.icons.filter((i) => !i.hidden && !taken.has(i.id));
		return icons.length ? [{ id: b.id, name: b.name, icons }] : [];
	}));

	let open = $state(false);
	let draft = $state<Omit<Goal, 'order'>>({ id: '', times: 3, period: 'week' }); // without an id, the sheet first asks for the icon
	const icon = $derived(store.icons.get(draft.id));
	const isNew = $derived(!taken.has(draft.id));

	function edit(goal?: Goal) {
		draft = goal ? { ...goal } : { id: '', times: 3, period: 'week' };
		open = true;
	}
	function choose(period: Goal['period']) {
		draft.period = period;
		draft.times = Math.min(draft.times, MOST[period]);
	}
	function save(event: SubmitEvent) {
		event.preventDefault();
		const goal = { ...draft, order: 0 }; // saveGoals sets the order
		saveGoals(isNew ? [...store.goals, goal] : store.goals.map((g) => (g.id === goal.id ? goal : g)));
		open = false;
	}
	function remove() {
		saveGoals(store.goals.filter(({ id }) => id !== draft.id));
		open = false;
	}
</script>

<main>
	<Header back>{t('Goals')}</Header>

	{#if store.goals.length}
		<section class="card">
			{#each store.goals as goal (goal.id)}
				{const { image, label } = $derived(store.icons.get(goal.id)!)}
				<button class="med" onclick={() => edit(goal)}>
					<img src="/icons/{image}.svg" alt="" />
					<div><b>{label}</b><small>{often(goal)}</small></div>
					<Glyph name="right" />
				</button>
			{/each}
		</section>
	{:else}
		<p class="empty">{t('Pick an icon and how often you want to log it. A small goal is a good one.')}</p>
	{/if}
	<button class="soft" onclick={() => edit()}>{t('+ Add goal')}</button>
</main>

<Sheet bind:open title={t(!icon ? 'What is your goal about?' : isNew ? 'New goal' : 'Edit goal')}>
	{#if icon}
		<form onsubmit={save}>
			<div class="about" tabindex="-1" {@attach (about) => about.focus()}>
				<img src="/icons/{icon.image}.svg" alt="" />
				<div><b>{icon.label}</b><small>{often(draft)}</small></div>
			</div>
			<div class="times" role="group" aria-label={t('How many times')}>
				<button type="button" aria-label={t('Fewer times')} disabled={draft.times === 1} onclick={() => draft.times--}><Glyph name="minus" size={22} /></button>
				<output>{draft.times}</output>
				<button type="button" aria-label={t('More times')} disabled={draft.times === MOST[draft.period]} onclick={() => draft.times++}><Glyph name="plus" size={22} /></button>
			</div>
			<div class="segments" role="radiogroup" aria-label={t('Period')}>
				{#each ['week', 'month'] as const as period (period)}
					<label><input class="visually-hidden" type="radio" name="period" checked={draft.period === period} onchange={() => choose(period)} /><b>{t(period === 'week' ? 'a week' : 'a month')}</b></label>
				{/each}
			</div>
			<button class="primary">{t('Save')}</button>
			{#if !isNew}<button type="button" class="quiet" onclick={remove}>{t('Delete')}</button>{/if}
		</form>
	{:else}
		{#each free as block (block.id)}
			<h3>{block.name}</h3>
			<div class="tiles">
				{#each block.icons as { id, image, label } (id)}<Tile {image} {label} on pressed={null} onclick={() => (draft.id = id)} />{/each}
			</div>
		{/each}
	{/if}
</Sheet>

<style>
	main { padding: env(safe-area-inset-top) var(--pad-right) calc(24px + env(safe-area-inset-bottom)) var(--pad-left); }
	.card { padding: 8px 16px; }
	button.med { width: 100%; padding: 0; border: 0; background: none; color: var(--muted); text-align: start; }
	button.med b { color: var(--text); overflow-wrap: anywhere; }

	h3 { margin: 18px 0 12px; font-size: 0.875rem; font-weight: 650; }
	.about { display: flex; align-items: center; gap: 14px; outline: none; }
	.about img { flex: none; width: 64px; padding: 13px; border-radius: 50%; background: var(--tile-on); }
	.about div { min-width: 0; }
	.about b { display: block; font-weight: 600; overflow-wrap: anywhere; }
	.about small { color: var(--muted); font-size: 0.875rem; }
	.times { display: flex; justify-content: center; align-items: center; gap: 20px; margin: 18px 0; }
	.times button { display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%; background: var(--soft); color: var(--soft-text); }
	.times button:disabled { opacity: 0.4; cursor: default; }
	output { min-width: 2ch; font-size: 2rem; font-weight: 700; font-variant-numeric: tabular-nums; text-align: center; }
	.segments { grid-auto-columns: 1fr; margin-bottom: 18px; }
</style>
