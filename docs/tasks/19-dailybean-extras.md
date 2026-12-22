# 19 More from DailyBean

These come after the MVP, and none of them needs a server. Each is a task of its own, listed in the suggested order.

1. Goals. "Log *wash face* 3 times a week." A Goals card on the entry page shows progress such as 2/3 and turns gold when reached. It needs one new table, `goals`, with an icon id, a number and a period. Progress is counted from the entries. See [dailybean-entry.jpg](../ref/dailybean-entry.jpg).
2. Themes. A theme is five bean shapes and a calendar background, as in [dailybean-themes.jpg](../ref/dailybean-themes.jpg). `Bean.svelte` is the only place that draws a bean, so a theme swaps what it draws. Start with two.
3. More report cards. Sleep Analysis plots bedtime and wake time per day. Icon Deep Dive shows how moods spread over the days with one icon.
4. PIN lock. A four-digit code when the app opens. It keeps curious people out, and it doesn't encrypt the data.
5. Share the month as a picture, drawn on a canvas and passed to `navigator.share()`.
6. Exercise and steps, typed in by hand. A web app can't read Apple Health or Health Connect.
7. Fortune cookie. One friendly line per day, from a list that ships with the app. See [dailybean-fortune.jpg](../ref/dailybean-fortune.jpg).
