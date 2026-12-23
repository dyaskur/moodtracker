# 11 Calendar filter

After this task the calendar can show one mood level or one icon instead of the beans. A month of "Depressed" or "racing thoughts" is then visible at a glance.

![The filter sheet over a filtered calendar](../ref/mock-filter.png)

## Build

1. The button at the top left of the calendar shows what is on display: the bean, a coloured dot, or the icon's picture. It opens a sheet titled "Show on calendar".
2. The sheet offers Mood first, then the scales in `settings.scales`, then every icon that has been logged at least once, grouped by block in the user's order. The icon on display stays in the list when its last day loses it.
3. Tapping one closes the sheet and changes the calendar. The choice stays until the app is closed, and the next start shows Mood.

## What each day shows

| Shown | Day circle |
| --- | --- |
| Mood | the bean |
| A scale | `Level` in that scale's colour, "None" included |
| An icon | the picture on `--tile-on` if the day has it |
| No value that day | the empty circle |

Below the grid, show a line such as "racing thoughts on 4 days" or "Depressed on 13 days, severe on 2". Leave it out for Mood, and for a month without any logged day. Tapping days, swiping and the day card work as before.

## Done when

- [x] The calendar and sheet match the picture in light and dark.
- [x] An icon that is hidden now but was logged earlier is in the list.
- [x] A day logged as None looks different from a day without a value.
- [x] The count matches the days shown, also in a month that has none.
