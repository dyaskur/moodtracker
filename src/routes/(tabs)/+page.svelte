<script module lang="ts">
	// Kept while the app is open, so a visit to an entry comes back to the same month and day.
	let chosen = $state<string>(); // 'YYYY-MM'; missing = the current month, also when a new one starts
	let picked = $state<string>();
</script>

<script lang="ts">
	import { goto } from '$app/navigation';
	import Bean from '#lib/Bean.svelte';
	import { longDate, monthName, toKey } from '#lib/dates.ts';
	import DayCard from '#lib/DayCard.svelte';
	import { MOODS } from '#lib/db.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import MonthPicker from '#lib/MonthPicker.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, store } from '#lib/store.svelte.ts';

	const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

	const thisMonth = $derived(store.today.slice(0, 7));
	const month = $derived(chosen ?? thisMonth);
	const title = $derived(monthName(`${month}-01`));
	const [year, index] = $derived(month.split('-').map(Number));
	const days = $derived(Array.from({ length: new Date(year, index, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`));
	const blanks = $derived((new Date(year, index - 1, 1).getDay() - settings.weekStart + 7) % 7);

	// The tapped day, or the last logged one. A tapped day without an entry counts as soon as it has one.
	const shown = $derived([picked, ...days.toReversed()].find((day) => day && day <= store.today && day.startsWith(month) && entries.has(day)));
	const entry = $derived(shown && entries.get(shown));

	let choosing = $state(false);
	let direction = $state(0); // 0 until the month changes, so the page opens without sliding

	function show(next: string) {
		choosing = false;
		if (next === month || next > thisMonth) return;
		direction = next > month ? 1 : -1;
		chosen = next === thisMonth ? undefined : next;
		picked = undefined;
	}

	function tap(day: string) {
		if (day === shown || !entries.has(day)) goto(`/entry?date=${day}`);
		picked = day;
	}

	let finger: Touch | undefined;
	function swipe(to: Touch) {
		if (!finger) return;
		const x = to.clientX - finger.clientX;
		const y = to.clientY - finger.clientY;
		if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) show(toKey(new Date(year, index - 1 - Math.sign(x))).slice(0, 7));
	}
</script>

<Header>
	<button class="month" onclick={() => (choosing = true)}>{title} <Glyph name="down" size={16} /></button>
</Header>

<div role="group" aria-label={title} ontouchstart={(e) => (finger = e.touches.length === 1 ? e.touches[0] : undefined)} ontouchend={(e) => swipe(e.changedTouches[0])}>
	<div class="week" aria-hidden="true">
		{#each WEEKDAYS as day, i (day)}<span>{WEEKDAYS[(i + settings.weekStart) % 7]}</span>{/each}
	</div>
	{#key month}
		<div class={['grid', direction && 'slide']} style:--direction={direction}>
			{#each days as day, i (day)}
				{const entry = $derived(entries.get(day))}
				<button
					class={{ picked: day === shown, today: day === store.today }}
					style:grid-column-start={i ? undefined : blanks + 1}
					aria-label={longDate(day) + (entry ? `, ${entry.mood ? MOODS[entry.mood] : 'logged'}` : '')}
					aria-current={day === store.today ? 'date' : undefined}
					aria-pressed={entry ? day === shown : undefined}
					disabled={day > store.today}
					onclick={() => tap(day)}
				>
					<i class={{ blank: !entry?.mood, logged: entry }}>{#if entry?.mood}<Bean mood={entry.mood} />{/if}</i>
					<span>{i + 1}</span>
				</button>
			{/each}
		</div>
	{/key}
</div>

{#if entry}
	<svg class="sprout" viewBox="0 0 30 18" aria-hidden="true">
		<path d="M15 18v-7" stroke="#62ad75" stroke-width="2" />
		<path d="M15 12C6 13 2 8 1 3c8-1 13 2 14 9z" fill="#62ad75" />
		<path d="M15 11c0-6 5-10 13-9-1 6-5 10-13 9z" fill="#8cc78f" />
	</svg>
	<DayCard {entry} />
{:else}
	<p class="empty">{entries.size ? 'Nothing logged this month.' : 'Tap the bean to log your first day.'}</p>
{/if}

<Sheet bind:open={choosing} title="Go to month"><MonthPicker {month} onpick={show} /></Sheet>

<style>
	button { padding: 0; border: 0; background: none; }
	.month { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 10px; }
	.week, .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
	.week { margin-top: 10px; color: var(--muted); font-size: 0.75rem; text-align: center; }
	.grid { row-gap: 10px; margin-top: 12px; }
	.slide { animation: slide 0.18s ease-out; }
	@keyframes slide { from { opacity: 0; transform: translateX(calc(var(--direction) * 32px)); } }

	.grid button { display: grid; justify-items: center; align-content: start; gap: 5px; }
	.grid button:disabled { opacity: 0.55; cursor: default; }
	.grid i { display: grid; place-items: center; width: min(43px, 100% - 4px); aspect-ratio: 1; }
	.grid span { padding: 0 8px; border-radius: 9px; color: var(--muted); font-size: 0.72rem; font-weight: 500; }
	.blank { border-radius: 50%; background: var(--day-empty); }
	.today .blank { background: var(--card); box-shadow: inset 0 0 0 2.5px var(--accent); }
	.blank.logged::after { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
	.picked span { background: var(--faint); color: var(--text); }
	.today span { background: var(--accent-strong); color: #fff; font-weight: 650; }

	.sprout { display: block; width: 28px; margin: 16px 0 -12px 28px; }
</style>
