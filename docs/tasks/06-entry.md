# 06 Entry page and icon blocks

After this task a full day can be logged with taps, on today or any past day. This completes the first usable version.

![Entry page](../ref/mock-entry.png)

Build the header, the bean card, the icon blocks and Done now. Tasks 7 to 10 add the other blocks.

## The page

- `/entry?date=2026-12-22` shows that day. If the date is missing, broken or in the future, show today.
- The header has a back arrow, the date, and a gear that opens `/customize`.
- Write the date in full, such as "Tuesday, December 22". Below 390 px wide use "Tue, Dec 22", because "Wednesday, September 30" doesn't fit there.
- Tapping the date opens the phone's own date picker. Changing the day replaces the address, so Back still leaves the page.
- "How was your day?" shows five beans. With no mood yet, all five are in colour. After a pick, the other four turn grey. Tapping the picked bean again clears it.
- Below it come `store.blocks` that aren't hidden, in their order, with one component per `kind`. A block that was hidden later still shows on days that use it.
- Done stays at the bottom of the screen and calls `goBack()`. Everything is already saved.
- "Delete this day" is a quiet text button at the end of the page, shown only if the day has something. It asks once in a sheet, calls `deleteEntry(date)` and goes back.

The date picker lies invisibly over the title, which works on phones and on desktop:

```svelte
<Header back>
	<label class="date">
		{title} <Glyph name="down" size={16} />
		<input
			type="date" aria-label="Change the day" value={date} max={store.today}
			onclick={(e) => e.currentTarget.showPicker()}
			onchange={(e) => goto(`/entry?date=${e.currentTarget.value || store.today}`, { replace: true })}
		/>
	</label>
</Header>

<style>
	.date { position: relative; display: inline-flex; align-items: center; gap: 4px; }
	.date input { position: absolute; inset: 0; opacity: 0; }
</style>
```

## Icon blocks

`src/lib/blocks/Icons.svelte` shows one block as a `<details>` card with five `Tile`s per row.

- A tap adds or removes the icon with `saveEntry`.
- Opening or closing a block is remembered in `block.collapsed` through `saveBlocks`.
- A closed block shows the day's picked icons as small pictures in its header, so nothing logged is out of sight.
- An icon that was hidden later still shows on days that use it, so it can be taken off.

## Offline test

Add this to `tests/offline.e2e.ts`. It relies on each bean button being named "great", "good", "okay", "bad" or "awful".

`tests/offline.e2e.ts`

```ts
test('a day logged without a network is there after a restart', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Log today' }).click();
	await page.getByRole('button', { name: 'good', exact: true }).click();
	await page.getByRole('button', { name: 'walk' }).click();
	await page.waitForTimeout(100); // a tap reaches the disk within about 10 ms
	await page.reload();
	await expect(page.getByRole('button', { name: 'good', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: 'walk' })).toHaveAttribute('aria-pressed', 'true');
});
```

## Done when

- [x] Ten fast taps on ten icons leave all ten on, also after a reload.
- [x] Taking everything off again removes the day from the calendar.
- [x] Opened from the calendar, both Done and Back return to the same month. Opened directly, they go to the calendar.
- [x] `/entry?date=2099-01-01` and `/entry?date=hello` show today.
- [x] `npm test` passes, including the new offline test.
