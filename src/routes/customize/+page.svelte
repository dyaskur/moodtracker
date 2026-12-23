<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fromAction } from 'svelte/attachments';
	import { prefersReducedMotion } from 'svelte/motion';
	import { SvelteSet } from 'svelte/reactivity';
	import { dndzone, dragHandle, dragHandleZone, SOURCES, TRIGGERS } from 'svelte-dnd-action';
	import { newId, type Block, type Icon, type Scale } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { SCALES } from '#lib/levels.ts';
	import { IMAGES } from '#lib/seed.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import RowSheet from '#lib/RowSheet.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, isMain, saveBlocks, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';

	let showHidden = $state(false);
	const folded = new SvelteSet<string>(); // only here, so making room to drag doesn't fold the entry page
	const used = $derived(new Set([...entries.values()].flatMap((e) => e.icons)));

	// While a finger drags, the library needs its own list with a placeholder in it. Save once, on release.
	// The keyboard saves after each step instead, and ends with a 'consider' event that must not bring this list back.
	// On touch, the library also sends a click of its own before the real one, which would then close the sheet that just opened.
	const flipDurationMs = $derived(prefersReducedMotion.current ? 0 : 150);
	let draggedBlocks = $state.raw<Block[]>();
	let lastOrder: string[] | undefined; // as last shown during the drag: above the first card is outside the list, where the library puts the block back
	const inUse = $derived(draggedBlocks ?? store.blocks.filter((b) => !b.hidden));
	const hidden = $derived(store.blocks.filter((b) => b.hidden));

	let draggedIcons = $state.raw<{ block: string; icons: Icon[] }>();
	const iconsOf = (b: Block) => (draggedIcons?.block === b.id ? draggedIcons.icons : b.icons.filter((i) => !i.hidden));

	/** The list as it is now, in the order of `moved`. Another window may have changed it during the drag. What isn't in `moved`, such as hidden ones, goes last. */
	function inOrder<Item extends { id: string }>(list: Item[], moved: string[]) {
		const place = ({ id }: Item) => (moved.includes(id) ? moved.indexOf(id) : moved.length);
		return list.toSorted((a, b) => place(a) - place(b));
	}
	/** After a move or a hidden icon nothing has the focus, and the next Tab would start at the top of the page. */
	const refocus = (moved?: HTMLElement | null) => { if (document.activeElement === document.body) moved?.focus(); };

	/** Closes the sheet of an icon that is gone. With the keyboard (a click without a count), the focus goes to 'New icon' in the same block. */
	function leave(event: MouseEvent) {
		drawing = false;
		if (!event.detail) tick().then(() => refocus(document.getElementById(`new-${block.id}`)));
	}

	const change = (id: string, fields: Partial<Block> | ((b: Block) => Partial<Block>)) => saveBlocks(store.blocks.map((b) => (b.id === id ? { ...b, ...(typeof fields === 'function' ? fields(b) : fields) } : b)));
	const changeIcon = (b: Block, id: string, fields: Partial<Icon>) => change(b.id, ({ icons }) => ({ icons: icons.map((i) => (i.id === id ? { ...i, ...fields } : i)) }));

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
		else saveBlocks([{ id: newId(), name: text, kind: 'icons', order: 0, always: true, icons: [] }, ...store.blocks]); // saveBlocks sets the order
		naming = false;
	}
	function saveIcon(event: SubmitEvent) {
		event.preventDefault();
		const fields = { label: icon.label.trim(), image: icon.image };
		if (icon.id) changeIcon(block, icon.id, fields);
		else change(block.id, (b) => ({ icons: [...b.icons, { id: newId(), ...fields }] }));
		drawing = false;
	}

	const main = $derived(isMain(store.blocks.find((b) => b.id === block.id) ?? block));
	let rowing = $state(false);
	let row = $state<string>(); // the one the sheet renames; missing = a new one
	function openRow(id?: string) {
		row = id;
		rowing = true;
	}
	const shown = $derived(store.scales.filter(({ hidden }) => !hidden));
	function toggle(id: string) {
		if (id in SCALES) settings.scales = (Object.keys(SCALES) as Scale[]).filter((s) => (s === id) !== settings.scales.includes(s));
		else change('scales', ({ rows }) => ({ rows: rows?.map((r) => (r.id === id ? { ...r, hidden: !r.hidden } : r)) }));
	}
</script>

<!-- The library doesn't listen for a touch that the phone cancels, for a call for example, and the card would stay in the air. -->
<svelte:window ontouchcancel={() => { if (draggedBlocks || draggedIcons) dispatchEvent(new Event('touchend')); }} />

<main>
	<Header back>{t('Customize')}</Header>
	<div class="tabs">
		<button aria-pressed={!showHidden} onclick={() => (showHidden = false)}>{t('In Use')}</button>
		<button aria-pressed={showHidden} onclick={() => (showHidden = true)}>{t('Hidden')}</button>
	</div>

	{#if !showHidden}
		<button class="soft" onclick={() => openName()}>{t('+ New block')}</button>
		<div
			aria-label={t('Blocks')}
			{@attach fromAction(dragHandleZone, () => ({ items: inUse, type: 'blocks', flipDurationMs, dropTargetStyle: {}, useCursorForDetection: true }))}
			onconsider={(e) => {
				const { source, trigger, id } = e.detail.info;
				if (source === SOURCES.POINTER) draggedBlocks = e.detail.items;
				else if (trigger === TRIGGERS.DRAG_STOPPED) refocus(e.currentTarget.children[inUse.findIndex((b) => b.id === id)]?.querySelector<HTMLElement>('.grab'));
				if (trigger === TRIGGERS.DRAGGED_OVER_INDEX) lastOrder = e.detail.items.map((b) => b.id);
			}}
			onfinalize={(e) => {
				const shown = e.detail.info.trigger === TRIGGERS.DROPPED_OUTSIDE_OF_ANY && lastOrder;
				saveBlocks(inOrder(store.blocks, shown || e.detail.items.map((b) => b.id)));
				draggedBlocks = lastOrder = undefined;
			}}
		>
			{#each inUse as b (b.id)}
				{const icons = $derived(iconsOf(b))}
				<div class="card block" aria-label={b.name} animate:flip={{ duration: flipDurationMs }}>
					<span class="grab" {@attach fromAction(dragHandle)} aria-label={t('Move {name}', { name: b.name })}></span>
					<div class="title">
						<h2>{b.name}</h2>
						{#if b.kind === 'icons'}<button class="pencil" aria-label={t('Rename {name}', { name: b.name })} onclick={() => openName(b)}><Glyph name="pencil" size={16} /></button>{/if}
						<button class="more" aria-label={t('More for {name}', { name: b.name })} onclick={() => openMenu(b)}><Glyph name="more" size={22} /></button>
						{#if b.kind === 'icons'}
							<button aria-label={t('Icons of {name}', { name: b.name })} aria-expanded={!folded.has(b.id)} onclick={() => { if (!folded.delete(b.id)) folded.add(b.id); }}><Glyph name={folded.has(b.id) ? 'down' : 'up'} /></button>
						{/if}
					</div>
					{#if b.kind === 'icons' && !folded.has(b.id)}
						<div class="tiles" style:--count={icons.length}>
							<div
								class="zone" aria-label={t('Icons of {name}', { name: b.name })}
								{@attach fromAction(dndzone, () => ({ items: icons, type: b.id, flipDurationMs, dropTargetStyle: {}, delayTouchStart: 250 }))}
								onclickcapture={(e) => { if (!e.isTrusted) e.stopPropagation(); }}
								onconsider={(e) => {
									const { source, trigger, id } = e.detail.info;
									if (source === SOURCES.POINTER) draggedIcons = { block: b.id, icons: e.detail.items };
									else if (trigger === TRIGGERS.DRAG_STOPPED) refocus(e.currentTarget.children[icons.findIndex((i) => i.id === id)] as HTMLElement);
								}}
								onfinalize={(e) => { const moved = e.detail.items.map((i) => i.id); change(b.id, (now) => ({ icons: inOrder(now.icons, moved) })); draggedIcons = undefined; }}
							>
								{#each icons as i (i.id)}
									<div aria-label={i.label} animate:flip={{ duration: flipDurationMs }}><Tile image={i.image} label={i.label} on pressed={null} onclick={() => openIcon(b, i)} /></div>
								{/each}
							</div>
							<button class="new" id="new-{b.id}" onclick={() => openIcon(b)}><i><Glyph name="plus" size={24} /></i>{t('New icon')}</button>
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
						<button class="text" aria-label={t('Show {name}', { name: b.name })} onclick={() => change(b.id, { hidden: false })}>{t('Show')}</button>
					</div>
				{/each}
			</section>
		{/if}
		{#each withHidden as b (b.id)}
			<section class="card">
				<div class="title"><h2>{b.name}</h2><small>{t('Tap to show')}</small></div>
				<div class="tiles">
					{#each b.icons.filter((i) => i.hidden) as i (i.id)}<Tile image={i.image} label={i.label} pressed={null} onclick={() => changeIcon(b, i.id, { hidden: false })} />{/each}
				</div>
			</section>
		{/each}
		{#if !hidden.length && !withHidden.length}<p class="empty">{t('Nothing is hidden.')}</p>{/if}
	{/if}
</main>

<Sheet bind:open={menu} title={block.name}>
	{#if block.kind === 'scales'}
		{#each store.scales as { id, name, colour, hidden } (id)}
			<div class="row">
				<i class="dot" style:background="var(--{colour}-2)"></i><span>{name}</span>
				<button class="pencil" aria-label={t('Rename {name}', { name })} onclick={() => openRow(id)}><Glyph name="pencil" size={16} /></button>
				<input type="checkbox" role="switch" aria-label={name} checked={!hidden} disabled={!hidden && shown.length === 1} onchange={() => toggle(id)} />
			</div>
		{/each}
		<button class="text" onclick={() => openRow()}>{t('+ Add your own')}</button>
	{/if}
	<label class="row main">
		{t('Always show on a day')}
		<input type="checkbox" role="switch" checked={main} onchange={() => change(block.id, { always: !main })} />
	</label>
	<button class="soft" onclick={() => { change(block.id, { hidden: true }); menu = false; }}>{t('Hide')}</button>
	{#if block.kind === 'icons' && block.id !== 'symptoms' && !store.blocks.find((b) => b.id === block.id)?.icons.some((i) => used.has(i.id))}
		<button class="quiet" onclick={() => { saveBlocks(store.blocks.filter((b) => b.id !== block.id)); menu = false; }}>{t('Delete')}</button>
	{:else if block.kind !== 'goals'}
		<p class="note">{t('Days that use it keep it.')}</p>
	{/if}
</Sheet>

<RowSheet bind:open={rowing} id={row} />

<Sheet bind:open={naming} title={t(name.id ? 'Rename block' : 'New block')}>
	<form onsubmit={saveName}>
		<label>{t('Name')} <input class="field" bind:value={name.text} required pattern=".*\S.*" maxlength="40" autocomplete="off" /></label>
		<button class="primary">{t('Save')}</button>
	</form>
</Sheet>

<Sheet bind:open={drawing} title={t(icon.id ? 'Edit icon' : 'New icon')}>
	<form onsubmit={saveIcon}>
		<div class="about">
			<img src="/icons/{icon.image}.svg" alt="" />
			<label>{t('Name')} <input class="field" bind:value={icon.label} required pattern=".*\S.*" maxlength="40" autocomplete="off" autocapitalize="none" /></label>
		</div>
		<fieldset>
			<legend>{t('Picture')}</legend>
			<div class="pictures">
				{#each IMAGES as image (image)}
					<label><input class="visually-hidden" type="radio" name="picture" bind:group={icon.image} value={image} aria-label={image.replaceAll('-', ' ')} /><img src="/icons/{image}.svg" alt="" loading="lazy" /></label>
				{/each}
			</div>
		</fieldset>
		<button class="primary">{t('Save')}</button>
		{#if icon.id}
			<div class="actions">
				<button type="button" class="quiet" onclick={(e) => { changeIcon(block, icon.id, { hidden: true }); leave(e); }}>{t('Hide')}</button>
				{#if !used.has(icon.id)}
					<button type="button" class="quiet" onclick={(e) => { change(block.id, (b) => ({ icons: b.icons.filter((i) => i.id !== icon.id) })); leave(e); }}>{t('Delete')}</button>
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

	.card > .med div { min-width: 0; overflow-wrap: anywhere; }
	.card > .med b { font-size: 0.97rem; }
	.card > .med + .med { border-top: 1px solid var(--line); }
	.card > .med { padding: 8px 0; }
	small { color: var(--muted); font-size: 0.78rem; }

	.row { display: flex; align-items: center; gap: 8px; min-height: 48px; font-size: 0.97rem; }
	.row span { min-width: 0; overflow-wrap: anywhere; }
	.row .pencil { display: grid; flex: none; place-items: center; width: 44px; height: 44px; margin-left: -8px; padding: 0; border: 0; background: none; color: var(--muted); }
	.main { margin-top: 4px; cursor: pointer; }
	[role='switch'] { flex: none; width: 46px; height: 28px; margin: 0 0 0 auto; border-radius: 14px; background: var(--faint); appearance: none; cursor: pointer; transition: background 0.15s; }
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
