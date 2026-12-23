# 16 Customize

After this task the person decides which blocks and icons they see, what they are called and in which order.

![Customize](../ref/mock-customize.png)

DailyBean's version: [dailybean-customize.jpg](../ref/dailybean-customize.jpg).

## The page

`/customize` has two tabs.

In Use lists the visible blocks in order. Each card has a grab bar for moving it, the name, a "•••" menu and an arrow to fold it.

- Icon blocks also have a pencil to rename them, their icons, and a "New icon" tile at the end. The arrow folds a card only on this page, to make room for dragging.
- "New block" at the top asks for a name and adds an empty icon block above the others.
- Tapping an icon opens a sheet to change its name and picture, or to hide it. A new icon uses the same sheet.
- The picture list in that sheet offers every image in `seed.ts`: `IMAGES`, which includes `EXTRA_IMAGES`.
- The "•••" menu has Hide. Highs & lows also lists its four scales there, with a switch each (`settings.scales`). The last one that is on can't be switched off, because hiding the block does that.

Hidden lists hidden blocks with a "Show" button, and hidden icons grouped by block. Tapping one brings it back. A hidden block names its icons, so it is clear what "Other" holds.

Hiding never takes anything off a day. The entry page still shows a hidden block, icon or scale on a day that uses it, so it can be read, changed or taken off there. Once taken off, it stays in place until the day is opened again. If it vanished at once, the second tap of a double tap would land on its neighbour and change another answer. An icon block without icons links back to this page.

"Delete" appears only for an icon, or a block of icons, that no day has ever used. Highs & lows, Sleep, Medications, the note and the photos can only be hidden, because "New block" couldn't bring them back, and so can Symptoms, which the daily chart and task 17 look up. Whatever a day has used can also only be hidden, because past days still need its name and picture. New ids come from `newId()` in `db.ts`, because `crypto.randomUUID()` is missing over plain http.

## Dragging

Blocks move by their grab bar. Icons move after a press of a quarter of a second, so a swipe that starts on an icon still scrolls the page and a normal tap opens the sheet. The code below was tested in Chrome with touch and with the keyboard.

- `useCursorForDetection` drops a block where the finger is. By default the middle of the card counts, and a tall card could never reach the top.
- After a tap by touch, the library sends a click of its own before the real one. The first opened the sheet and the second closed it, so the icon area ignores clicks that don't come from the browser.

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
	// Only the order is taken from it: another window may have changed the blocks during the drag.
	let draggedBlocks = $state.raw<Block[]>();
	const inUse = $derived(draggedBlocks ?? store.blocks.filter((b) => !b.hidden));
	function inOrder<Item extends { id: string }>(list: Item[], moved: string[]) {
		const place = ({ id }: Item) => (moved.includes(id) ? moved.indexOf(id) : moved.length); // hidden ones go last
		return list.toSorted((a, b) => place(a) - place(b));
	}

	let draggedIcons = $state.raw<{ block: string; icons: Icon[] }>();
	const iconsOf = (b: Block) => (draggedIcons?.block === b.id ? draggedIcons.icons : b.icons.filter((i) => !i.hidden));

	function saveIcons(block: Block, moved: string[]) {
		saveBlocks(store.blocks.map((b) => (b.id === block.id ? { ...b, icons: inOrder(b.icons, moved) } : b)));
		draggedIcons = undefined;
	}
</script>

<div
	{@attach fromAction(dragHandleZone, () => ({ items: inUse, type: 'blocks', flipDurationMs: 150, dropTargetStyle: {}, useCursorForDetection: true }))}
	onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedBlocks = e.detail.items; }}
	onfinalize={(e) => { saveBlocks(inOrder(store.blocks, e.detail.items.map((b) => b.id))); draggedBlocks = undefined; }}
>
	{#each inUse as block (block.id)}
		<div class="card">
			<span class="grab" {@attach fromAction(dragHandle)} aria-label="Move {block.name}"></span>
			<h2>{block.name}</h2>
			<div
				class="tiles"
				{@attach fromAction(dndzone, () => ({ items: iconsOf(block), type: block.id, flipDurationMs: 150, dropTargetStyle: {}, delayTouchStart: 250 }))}
				onclickcapture={(e) => { if (!e.isTrusted) e.stopPropagation(); }}
				onconsider={(e) => { if (e.detail.info.source === SOURCES.POINTER) draggedIcons = { block: block.id, icons: e.detail.items }; }}
				onfinalize={(e) => saveIcons(block, e.detail.items.map((i) => i.id))}
			>
				{#each iconsOf(block) as icon (icon.id)}<div><Tile image={icon.image} label={icon.label} on /></div>{/each}
			</div>
		</div>
	{/each}
</div>
```

Keep the "New icon" tile outside the drag area. The library expects that area to hold only its own items. To still show it right after the last icon, both share one grid: the drag area is a subgrid over all rows, and the tile lies on its first free cell.

Three more things the library leaves to the page:

- A block dropped above the first card is outside the list, and the library puts it back where it was. The page remembers the order it showed last and saves that.
- After a move with the keyboard nothing has the focus. The page gives it back to the block's grab bar or the icon.
- It doesn't listen for `touchcancel`, which a phone sends when a call comes in, and the card would stay in the air. The page passes it on as `touchend`.

The sheets change the block as it is in `store.blocks` at that moment, and not the copy they opened with. Otherwise a sheet left open in one window undoes what another window saved.

The page adds `animate:flip` to both lists, so the others slide out of the way. With "reduce motion" on, they jump.

## Done when

- [x] The page matches the picture in light and dark.
- [x] A new order of blocks and icons shows on the entry page and survives a restart.
- [x] Swiping over icons scrolls the page and moves nothing.
- [x] Renaming an icon changes it in old entries too. Hiding it leaves them as they were.
- [x] An icon that was used once offers Hide and no Delete.
- [x] Blocks and icons can be moved with the keyboard: Enter or Space picks up, arrows move, Enter drops.
