# 19 More from DailyBean

These come after the MVP, and none of them needs a server. Each part is a commit of its own.

New blocks on the entry page are only added to the list in `src/lib/seed.ts`. `load()` puts a special block that the device doesn't have yet next to its neighbour from that list, in memory. Saved days and blocks stay as they are, and the new block reaches the disk with the next change on `/customize`.

## 1 Goals

"Log *wash face* 3 times a week", as in [dailybean-entry.jpg](../ref/dailybean-entry.jpg).

- The `goals` table came with version 2 of the database. Its key is the id of the icon, so an icon has one goal and two phones agree on it. A goal asks for up to 7 times a week or 28 times a month.
- Nothing about progress is saved. It is the number of days with the icon in the week or month around the open day, and the week starts where Settings says.
- The Goals card is a block, so it folds, moves and hides like the others. A tap on a goal logs its icon for that day.
- A reached goal turns gold and gets a tick. The card gets a gold edge when all of them are reached.
- `/goals` has the list. Symptoms aren't offered there, because nobody aims for one.
- An icon that is deleted takes its goal along.

## 2 Themes

A theme is five looks and something behind the calendar, as in [dailybean-themes.jpg](../ref/dailybean-themes.jpg). Besides the beans there are two, both our own drawings:

| Theme | Great to awful | Behind the calendar |
| --- | --- | --- |
| Sky | sun, sun behind a cloud, cloud, rain, thunder | hills and two balloons, with stars in the dark |
| Garden | sunflower, blossom, leaf, bellflower, acorn | a meadow with flowers |

- "Bean theme" in Settings opens a sheet that shows all three. The choice is `settings.beans`.
- `src/lib/themes.ts` has every shape as a path, because the month's picture (part 5) draws the same ones on a canvas. `Bean.svelte` is still the only place in the app that draws a bean.
- The faces are the same in every theme, and each look has an outline of its own. So a mood can be told without its colour.
- The colours are in `app.css` under `[data-beans]`, and the root element carries the chosen name. The charts use the same `--mood` variables, so they follow the theme. The dots for medications are now `--accent`, because "taken" has nothing to do with a mood.
- To add a theme, add it to `THEMES` and give it colours and a `--notch`, the colour of its ground.
