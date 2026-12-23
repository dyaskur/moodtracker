# 15 Annual report

After this task the Annual tab shows a whole year on one screen.

![Annual report](../ref/mock-annual.png)

## Build

1. The year button opens a sheet with every year that has a logged day, plus the current one.
2. `src/lib/report/YearInBeans.svelte` is a grid with twelve columns for the months and 31 rows for the days. Each rated day is a small rounded cell in the mood's colour. Days without a mood are pale, and days that don't exist, such as February 30, are blank.
3. Tapping a month opens the monthly report for that month. The whole column is the button, because a single letter is too small to tap.
4. Mood Flow shows the average mood per month, with one point per month. A month without a rated day has no point, and the line connects across it.
5. Mood Bar, Frequently Recorded and Best & Worst are the components of task 14, given the whole year.

Both tabs share one chosen month. Picking 2025 in Annual moves Monthly to the same month of 2025. A year without a logged day shows "Nothing logged this year."

The cells are too small to tell moods apart by colour alone, so give the grid a text alternative: "2026: 58 great, 101 good, 81 okay, 73 bad, 25 awful days".

## Done when

- [x] The page matches the picture in light and dark.
- [x] February has 28 cells in 2026 and 29 in 2028.
- [x] Switching between Monthly and Annual keeps the chosen month and year.
- [x] With ten years of sample days, changing the year feels instant.
