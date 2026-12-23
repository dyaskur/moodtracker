# 12 Journal and search

After this task every day can be read as one list, newest first, and searched.

![Journal](../ref/mock-journal.png)

## Build

Build it in `src/routes/(tabs)/journal/+page.svelte` from the `DayCard` of task 5.

- Group the cards by month, with a heading such as "December 2026" that sticks to the top while scrolling.
- Show 30 cards, and add 30 more when the end of the list comes into view (`IntersectionObserver`). Ten years of cards at once would be slow.
- The search field looks in notes, icon names and medication names. It ignores capitals, and every typed word has to match somewhere in the day.
- While searching, show the number of days found above the list, such as "4 days".
- Use `<input type="search">` with the `.clear` button of the other fields. Firefox has no clear button of its own, and iPhones have long left it out. Enter closes the phone's keyboard, which covers the results.
- Coming back from an entry returns to the same place in the list. SvelteKit restores the scroll position if the list is still long enough, so keep the number of shown cards and the search text in a `<script module>` block. The pictures in a card need a fixed height too, or the list is too short while they load and the page ends up on another day. Opening Journal from the tab bar starts with 30 cards again, because a long list opens slowly.

Empty states: "Your days will show here." for an empty app, and "No days match 'walk'." for a search without results.

## Done when

- [x] The page matches the picture in light and dark.
- [x] Searching "walk rani" finds a day with both words, also if one is an icon and the other is in the note.
- [x] Opening the 50th card and going back lands on that card.
- [x] With 3,650 sample days, typing in the search field stays smooth.
