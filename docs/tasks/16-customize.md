# 16 Customize

After this task the person decides which blocks and icons they see, what they are called and in which order.

![Customize](../ref/mock-customize.png)

DailyBean's version: [dailybean-customize.jpg](../ref/dailybean-customize.jpg).

## The page

`/customize` has two tabs.

In Use lists the visible blocks in order. Each card has a grab bar for moving it, the name, a "•••" menu and an arrow to fold it.

- Icon blocks also have a pencil to rename them, their icons, and a "New icon" tile at the end.
- "New block" at the top asks for a name and adds an empty icon block above the others.
- Tapping an icon opens a sheet to change its name and picture, or to hide it. A new icon uses the same sheet.
- The picture list in that sheet offers every image in `seed.ts`, including `EXTRA_IMAGES`.
- The "•••" menu has Hide. Highs & lows also lists its four scales there, with a switch each (`settings.scales`).

Hidden lists hidden blocks with a "Show" button, and hidden icons grouped by block. Tapping one brings it back.

"Delete" appears only for a block or icon that no day has ever used. Everything else can only be hidden, because past days still need its name and picture. New ids come from `newId()` in `db.ts`, because `crypto.randomUUID()` is missing over plain http.

## Dragging

Blocks move by their grab bar. Icons move after a short press, so a swipe that starts on an icon still scrolls the page. The code below was tested in Chrome with touch and with the keyboard.

`src/app.d.ts`

```ts
import type { DndEvent } from 'svelte-dnd-action';

declare module 'svelte/elements' {
	// Events sent by svelte-dnd-action.
	interface DOMAttributes<T extends EventTarget> {
		onconsider?: (event: CustomEvent<DndEvent<any>> & { currentTarget: EventTarget & T }) => void;
		onfinalize?: (event: CustomEvent<DndEvent<any>> & { currentTarget: EventTarget & T }) => void;
	}
}
```

```svelte
<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { dndzone, dragHandle, dragHandleZone, SOURCES } from 'svelte-dnd-action';
	import Tile from '#lib/Tile.svelte';
	import type { Block, Icon } from '#lib/db.ts';
	import { saveBlocks, store } from '#lib/store.svelte.ts';

	// While a finger drags, the library needs its own list with a placeholder in it. Save once, on release.
	// The keyboard saves after each step instead, and ends with a 'consider' event that must not bring this list back.
	let draggedBlocks = $state.raw<Block[]>();
	const inUse = $derived(draggedBlocks ?? store.blocks.filter((b) => !b.hidden));
	const hidden = $derived(store.blocks.filter((b) => b.hidden));

	let draggedIcons = $state.raw<{ block: string; icons: Icon[] }>();
	const iconsOf = (b: Block) => (draggedIcons?.block === b.id ? draggedIcons.icons : b.icons.filter((i) => !i.hidden));

	function saveIcons(block: Block, icons: Icon[]) {
		saveBlocks(store.blocks.map((b) => (b.id === block.id ? { ...b, icons: [...icons, ...b.icons.filter((i) => i.hidden)] } : b)));
		draggedIcons = undefined;
	}
</script>

<div
	{@attach fromAction(dragHandleZone, () => ({ items: inUse, type: 'blocks', flipDurationMs: 150, dropTargetStyle: {} }))}
	onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedBlocks = e.detail.items; }}
	onfinalize={(e) => { saveBlocks([...e.detail.items, ...hidden]); draggedBlocks = undefined; }}
>
	{#each inUse as block (block.id)}
		<article class="card">
			<span class="grab" {@attach fromAction(dragHandle)} aria-label="Move {block.name}"></span>
			<h2>{block.name}</h2>
			<div
				class="tiles"
				{@attach fromAction(dndzone, () => ({ items: iconsOf(block), type: block.id, flipDurationMs: 150, dropTargetStyle: {}, delayTouchStart: true }))}
				onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedIcons = { block: block.id, icons: e.detail.items }; }}
				onfinalize={(e) => saveIcons(block, e.detail.items)}
			>
				{#each iconsOf(block) as icon (icon.id)}<div><Tile image={icon.image} label={icon.label} on /></div>{/each}
			</div>
		</article>
	{/each}
</div>
```

Keep the "New icon" tile outside the drag area. The library expects that area to hold only its own items.

## Done when

- [ ] The page matches the picture in light and dark.
- [ ] A new order of blocks and icons shows on the entry page and survives a restart.
- [ ] Swiping over icons scrolls the page and moves nothing.
- [ ] Renaming an icon changes it in old entries too. Hiding it leaves them as they were.
- [ ] An icon that was used once offers Hide and no Delete.
- [ ] Blocks and icons can be moved with the keyboard: Enter or Space picks up, arrows move, Enter drops.
