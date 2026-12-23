# 13 Daily chart

After this task the monthly report opens with one chart that lines up highs, lows, sleep, medications and symptoms by day. It shows what no single card can: sleep getting short two days before a high, or missed doses before a low.

![Monthly report](../ref/mock-report.png)

## Page

`src/routes/(tabs)/report/+page.svelte` has the tabs Monthly, Range and Annual, and a button that opens the month sheet from task 5, or for Range a sheet with the last 14, 30 or 90 days and two date fields for up to a year. `DailyChart` takes a list of days, and `split()` cuts more than 31 days into several charts. Keep the tab and the month in a `<script module>` block. The chart goes in `src/lib/report/DailyChart.svelte`.

## Rows

Every row is one SVG of the same width, and a day has the same x in all of them. With `step = width / days in the month`, day `n` is centred at `(n - 0.5) * step`, and bars are `step - 3` wide. Light vertical lines mark days 1, 8, 15, 22 and 29.

| Row | A logged day | Text on the right |
| --- | --- | --- |
| Elevated and Depressed | One shared middle line. Highs go up and lows go down, 13 px per level, in the level's colour. A day with both shows both. Both None is a small green dot on the line | |
| Irritable, Anxious | One bar each, 6 px per level. None is a faint dot | |
| Sleep | 3.8 px per hour, at most 12 hours, over a pale band from 7 to 9 hours. Under 6 hours is amber. "Didn't sleep" is an amber dot at the bottom | "avg 7h 14m" |
| Each medication used this month | Filled dot if every dose was taken, half-filled for some, ring for none. As needed: a filled dot if taken | "18 of 21 days" |
| Each icon of the Symptoms block used this month, most frequent first | Filled dot | "6 days" |

- A day without a value draws nothing in that row, so a gap never looks like a zero.
- The medication name includes dose and count, such as "Lithium 300 mg ×3" or "Hydroxyzine 25 mg as needed". If the dose changed during the month, show both: "Lithium 300 mg ×3 → 400 mg ×3".
- A black triangle marks the day on which a dose changed, and a line below it names the date, also on paper. `doseChanges()` compares each logged day with the one logged before it, so the first day of the chart can have a triangle too. If the first days with the new dose weren't logged, the triangle comes later than the change.
- A black diamond on the middle line marks a mixed day.
- "18 of 21 days" is days with every dose taken, out of days where doses were planned. A medication that was only taken as needed says "4 days".
- Show five symptoms, then a "Show all 9" button that turns into "Show fewer".
- Leave out scales that are off in Settings, and rows without any value this month. Without any row, show "Log highs & lows, sleep or medications to see them side by side."

## Reading one day

A dashed line marks the chosen day, and a line of text above the chart says what it holds: "Mon 14 Depressed severe · Anxious severe · 10h 30m sleep · Lithium 0 of 3".

- The text names the levels above None, the sleep, missed doses and symptoms. If every level is None, also of scales that are off in Settings, it says "Steady day", and if every dose was taken "All meds taken".
- It starts on the last logged day of the month, and stays on the chosen day when another window saves something.
- A tap or a sideways drag anywhere on the chart moves it. Use pointer events with `touch-action: pan-y`, so the page still scrolls up and down. Chrome sends one or two moves before it knows that a finger is scrolling, so follow a finger only once it has gone more than 8 px sideways.
- For keyboards and screen readers, add a visually hidden `<input type="range">` from 1 to the last day, tied to the same value, with the text as its `aria-valuetext`.
- Put the texts of all days on top of each other and show one of them. The box is then as tall as the longest, and the chart doesn't jump.

## Done when

- [x] With sample days, the chart matches the picture in light and dark.
- [x] February with 28 days and December with 31 both fill the full width.
- [x] A day with a high and a low shows both. A day that wasn't logged is empty in every row.
- [x] The average leaves out nights that weren't logged, and counts "didn't sleep" as 0.
- [x] Dragging across the chart follows the finger, and scrolling the page over it still works.
- [x] The last 14, 30 and 90 days end today, and a dose changed on the first of them shows.
- [x] A month without any data shows "Nothing logged this month."
