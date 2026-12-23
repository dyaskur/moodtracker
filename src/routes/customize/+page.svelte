<script lang="ts">
	import { flip } from 'svelte/animate';
	import { fromAction } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';
	import { SvelteSet } from 'svelte/reactivity';
	import { dndzone, dragHandle, dragHandleZone, SOURCES } from 'svelte-dnd-action';
	import { newId, type Block, type Icon, type Scale } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { SCALES } from '#lib/levels.ts';
	import { IMAGES } from '#lib/seed.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, saveBlocks, store } from '#lib/store.svelte.ts';
	import Tile from '#lib/Tile.svelte';

	let showHidden = $state(false);
	const folded = new SvelteSet<string>(); // only here, so making room to drag doesn't fold the entry page
	const used = $derived(new Set([...entries.values()].flatMap((e) => e.icons)));

	// While a finger drags, the library needs its own list with a placeholder in it. Save once, on release.
	// The keyboard saves after each step instead, and ends with a 'consider' event that must not bring this list back.
	// On touch, the library also sends a click of its own before the real one, which would then close the sheet that just opened.
	const flipDurationMs = $derived(prefersReducedMotion.current ? 0 : 150);
	let draggedBlocks = $state.raw<Block[]>();
	const inUse = $derived(draggedBlocks ?? store.blocks.filter((b) => !b.hidden));
	const hidden = $derived(store.blocks.filter((b) => b.hidden));

	let draggedIcons = $state.raw<{ block: string; icons: Icon[] }>();
	const iconsOf = (b: Block) => (draggedIcons?.block === b.id ? draggedIcons.icons : b.icons.filter((i) => !i.hidden));

	const change = (id: string, fields: Partial<Block>) => saveBlocks(store.blocks.map((b) => (b.id === id ? { ...b, ...fields } : b)));
	const changeIcon = (b: Block, id: string, fields: Partial<Icon>) => change(b.id, { icons: b.icons.map((i) => (i.id === id ? { ...i, ...fields } : i)) });

	// What the sheets are about. Without an id it is a new one.
	let block = $state.raw(store.blocks[0]);
	let menu = $state(false);
	let naming = $state(false);
	let name = $state({ id: '', text: '' });
	let drawing = $state(false);
	let icon = $state({ id: '', label: '', image: '' });

	function openMenu(b: Block) {
		block = b;
		menu = true;
	}
	function openName(b?: Block) {
		name = { id: b?.id ?? '', text: b?.name ?? '' };
		naming = true;
	}
	function openIcon(b: Block, { id, label, image } = { id: '', label: '', image: 'star' }) {
		block = b;
		icon = { id, label, image };
		drawing = true;
	}

	function saveName(event: SubmitEvent) {
		event.preventDefault();
		const text = name.text.trim();
		if (name.id) change(name.id, { name: text });
		else saveBlocks([{ id: newId(), name: text, kind: 'icons', order: 0, icons: [] }, ...store.blocks]); // saveBlocks sets the order
		naming = false;
	}
	function saveIcon(event: SubmitEvent) {
		event.preventDefault();
		const fields = { label: icon.label.trim(), image: icon.image };
		if (icon.id) changeIcon(block, icon.id, fields);
		else change(block.id, { icons: [...block.icons, { id: newId(), ...fields }] });
		drawing = false;
	}

	const scales = Object.keys(SCALES) as Scale[];
	const toggle = (scale: Scale) => { settings.scales = scales.filter((s) => (s === scale) !== settings.scales.includes(s)); };
</script>

<main>
	<Header back>Customize</Header>
	<div class="tabs">
		<button aria-pressed={!showHidden} onclick={() => (showHidden = false)}>In Use</button>
		<button aria-pressed={showHidden} onclick={() => (showHidden = true)}>Hidden</button>
	</div>

	{#if !showHidden}
		<button class="soft" onclick={() => openName()}>+ New block</button>
		<div
			aria-label="Blocks"
			{@attach fromAction(dragHandleZone, () => ({ items: inUse, type: 'blocks', flipDurationMs, dropTargetStyle: {}, useCursorForDetection: true }))}
			onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedBlocks = e.detail.items; }}
			onfinalize={(e) => { saveBlocks([...e.detail.items, ...hidden]); draggedBlocks = undefined; }}
		>
			{#each inUse as b (b.id)}
				{const icons = $derived(iconsOf(b))}
				<div class="card block" aria-label={b.name} animate:flip={{ duration: flipDurationMs }}>
					<span class="grab" {@attach fromAction(dragHandle)} aria-label="Move {b.name}"></span>
					<div class="title">
						<h2>{b.name}</h2>
						{#if b.kind === 'icons'}<button class="pencil" aria-label="Rename {b.name}" onclick={() => openName(b)}><Glyph name="pencil" size={16} /></button>{/if}
						<button class="more" aria-label="More for {b.name}" onclick={() => openMenu(b)}><Glyph name="more" size={22} /></button>
						{#if b.kind === 'icons'}
							<button aria-label="Icons of {b.name}" aria-expanded={!folded.has(b.id)} onclick={() => { if (!folded.delete(b.id)) folded.add(b.id); }}><Glyph name={folded.has(b.id) ? 'down' : 'up'} /></button>
						{/if}
					</div>
					{#if b.kind === 'icons' && !folded.has(b.id)}
						<div class="tiles" style:--count={icons.length}>
							<div
								class="zone" aria-label="Icons of {b.name}"
								{@attach fromAction(dndzone, () => ({ items: icons, type: b.id, flipDurationMs, dropTargetStyle: {}, delayTouchStart: 250 }))}
								onclickcapture={(e) => { if (!e.isTrusted) e.stopPropagation(); }}
								onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedIcons = { block: b.id, icons: e.detail.items }; }}
								onfinalize={(e) => { change(b.id, { icons: [...e.detail.items, ...b.icons.filter((i) => i.hidden)] }); draggedIcons = undefined; }}
							>
								{#each icons as i (i.id)}
									<div aria-label={i.label} animate:flip={{ duration: flipDurationMs }}><Tile image={i.image} label={i.label} on pressed={null} onclick={() => openIcon(b, i)} /></div>
								{/each}
							</div>
							<button class="new" onclick={() => openIcon(b)}><i><Glyph name="plus" size={24} /></i>New icon</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{:else}
		{const withHidden = $derived(inUse.filter((b) => b.icons.some((i) => i.hidden)))}
		{#if hidden.length}
			<section class="card">
				{#each hidden as b (b.id)}
					<div class="med">
						<div><b>{b.name}</b><small>{b.icons.filter((i) => !i.hidden).map((i) => i.label).join(', ')}</small></div>
						<button class="text" aria-label="Show {b.name}" onclick={() => change(b.id, { hidden: false })}>Show</button>
					</div>
				{/each}
			</section>
		{/if}
		{#each withHidden as b (b.id)}
			<section class="card">
				<div class="title"><h2>{b.name}</h2><small>Tap to show</small></div>
				<div class="tiles">
					{#each b.icons.filter((i) => i.hidden) as i (i.id)}<Tile image={i.image} label={i.label} pressed={null} onclick={() => changeIcon(b, i.id, { hidden: false })} />{/each}
				</div>
			</section>
		{/each}
		{#if !hidden.length && !withHidden.length}<p class="empty">Nothing is hidden.</p>{/if}
	{/if}
</main>

<Sheet bind:open={menu} title={block.name}>
	{#if block.kind === 'scales'}
		{#each scales as scale (scale)}
			{const on = $derived(settings.scales.includes(scale))}
			<label class="row">
				<i class="dot" style:background="var(--{scale}-2)"></i>{SCALES[scale].label}
				<input type="checkbox" role="switch" checked={on} disabled={on && settings.scales.length === 1} onchange={() => toggle(scale)} />
			</label>
		{/each}
	{/if}
	<button class="soft" onclick={() => { change(block.id, { hidden: true }); menu = false; }}>Hide</button>
	{#if block.kind === 'icons' && block.id !== 'symptoms' && !block.icons.some((i) => used.has(i.id))}
		<button class="quiet" onclick={() => { saveBlocks(store.blocks.filter((b) => b.id !== block.id)); menu = false; }}>Delete</button>
	{:else}
		<p class="note">Days that use it keep it.</p>
	{/if}
</Sheet>

<Sheet bind:open={naming} title={name.id ? 'Rename block' : 'New block'}>
	<form onsubmit={saveName}>
		<label>Name <input class="field" bind:value={name.text} required pattern=".*\S.*" maxlength="40" autocomplete="off" /></label>
		<button class="primary">Save</button>
	</form>
</Sheet>

<Sheet bind:open={drawing} title={icon.id ? 'Edit icon' : 'New icon'}>
	<form onsubmit={saveIcon}>
		<div class="about">
			<img src="/icons/{icon.image}.svg" alt="" />
			<label>Name <input class="field" bind:value={icon.label} required pattern=".*\S.*" maxlength="40" autocomplete="off" autocapitalize="none" /></label>
		</div>
		<fieldset>
			<legend>Picture</legend>
			<div class="pictures">
				{#each IMAGES as image (image)}
					<label><input class="visually-hidden" type="radio" bind:group={icon.image} value={image} aria-label={image.replaceAll('-', ' ')} /><img src="/icons/{image}.svg" alt="" loading="lazy" /></label>
				{/each}
			</div>
		</fieldset>
		<button class="primary">Save</button>
		{#if icon.id}
			<div class="actions">
				<button type="button" class="quiet" onclick={() => { changeIcon(block, icon.id, { hidden: true }); drawing = false; }}>Hide</button>
				{#if !used.has(icon.id)}
					<button type="button" class="quiet" onclick={() => { change(block.id, { icons: block.icons.filter((i) => i.id !== icon.id) }); drawing = false; }}>Delete</button>
				{/if}
			</div>
		{/if}
	</form>
</Sheet>

<style>
	main { padding: env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom)); }

	.block { position: relative; padding-top: 22px; }
	.grab { position: absolute; top: 0; left: calc(50% - 60px); width: 120px; height: 44px; }
	.grab::before { content: ''; position: absolute; top: 10px; left: 23px; width: 74px; height: 4px; border-radius: 2px; background: var(--faint); }
	:global(#dnd-action-dragged-el.card) { box-shadow: 0 10px 34px #0003; }

	.title { gap: 2px; }
	.block h2 { flex: 0 1 auto; min-width: 0; overflow-wrap: anywhere; }
	.block .title button { position: relative; display: grid; flex: none; place-items: center end; width: 44px; height: 44px; padding: 0; border: 0; background: none; color: var(--muted); } /* above the grab bar */
	.block .title .pencil { place-items: center start; padding-left: 6px; }
	.pencil :global(svg) { fill: currentColor; }
	.block .title .more { margin-left: auto; }
	@media (max-width: 11em) { .block .title { flex-wrap: wrap; } .block h2 { flex-basis: 100%; } } /* large text */

	/* 'New icon' has to stay out of the drag area, so it lies on top, in the first free cell. */
	.tiles { margin-top: 14px; }
	.zone { display: grid; grid-area: 1 / 1 / span max(1, round(up, var(--count) / var(--columns), 1)) / -1; grid-template: subgrid / subgrid; }
	.zone { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
	.zone > div { border-radius: 12px; }
	.zone :global(img) { pointer-events: none; } /* or a long press opens the browser's menu for pictures */
	.new { display: grid; grid-area: calc(round(down, var(--count) / var(--columns), 1) + 1) / calc(mod(var(--count), var(--columns)) + 1); justify-items: center; align-content: start; gap: 5px; padding: 0; border: 0; background: none; color: var(--accent-text); font-size: 0.7rem; font-weight: 600; line-height: 1.15; }
	.new i { display: grid; place-items: center; width: min(50px, 100%); aspect-ratio: 1; border-radius: 50%; background: var(--soft); }

	.card > .med b { font-size: 0.97rem; }
	.card > .med + .med { border-top: 1px solid var(--line); }
	.card > .med { padding: 8px 0; }
	small { color: var(--muted); font-size: 0.78rem; }

	.row { display: flex; align-items: center; gap: 8px; min-height: 48px; font-size: 0.97rem; cursor: pointer; }
	[role='switch'] { flex: none; width: 46px; height: 28px; margin: 0 0 0 auto; border-radius: 14px; background: var(--faint); appearance: none; cursor: inherit; transition: background 0.15s; }
	[role='switch']::before { content: ''; display: block; width: 22px; height: 22px; margin: 3px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px #0003; transition: translate 0.15s; }
	[role='switch']:checked { background: var(--accent-strong); }
	[role='switch']:checked::before { translate: 18px; }
	[role='switch']:disabled { opacity: 0.5; cursor: default; }
	.note { margin: 12px 0 0; color: var(--muted); font-size: 0.81rem; }

	form label:not(.pictures *) { display: grid; gap: 6px; margin-bottom: 14px; color: var(--muted); font-size: 0.81rem; }
	.field { width: 100%; color: var(--text); font-size: 1rem; } /* below 16 px, iPhones zoom in when a field is tapped */
	.about { display: flex; align-items: center; gap: 14px; }
	.about label { flex: 1; min-width: 0; }
	.about img { flex: none; width: 64px; padding: 13px; border-radius: 50%; background: var(--tile-on); }
	fieldset { min-width: 0; margin: 0 0 14px; padding: 0; border: 0; }
	legend { padding: 0; margin-bottom: 6px; color: var(--muted); font-size: 0.81rem; }
	.pictures { display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 4px; max-height: 36dvh; padding: 4px; border-radius: 12px; background: var(--inset); overflow-y: auto; overscroll-behavior: contain; }
	.pictures label { position: relative; display: grid; place-items: center; height: 46px; border-radius: 12px; cursor: pointer; }
	.pictures img { width: 28px; height: 28px; }
	.pictures label:has(:checked) { background: var(--soft); box-shadow: inset 0 0 0 2px var(--accent-strong); }
	.pictures label:has(:focus-visible) { outline: 2.5px solid var(--accent-text); }
	.actions { display: flex; }
</style>
