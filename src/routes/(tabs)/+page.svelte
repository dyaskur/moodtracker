<script module lang="ts">
	// Kept while the app is open, so a visit to an entry comes back to the same month and day.
	let chosen = $state<string>(); // 'YYYY-MM'; missing = the current month, also when a new one starts
	let picked = $state<string>();
	let lens = $state('mood'); // what the days show: 'mood', a scale, or the id of an icon
</script>

<script lang="ts">
	import { goto } from '$app/navigation';
	import Backdrop from '#lib/Backdrop.svelte';
	import Bean from '#lib/Bean.svelte';
	import { dayCount, daysOf, longDate, monthName, toKey, weekdays } from '#lib/dates.ts';
	import DayCard from '#lib/DayCard.svelte';
	import { MOODS, type Entry } from '#lib/db.ts';
	import Fortune from '#lib/Fortune.svelte';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { iPhone } from '#lib/install.svelte.ts';
	import InstallCard from '#lib/InstallCard.svelte';
	import Level from '#lib/Level.svelte';
	import { LEVELS } from '#lib/levels.ts';
	import MonthPicker from '#lib/MonthPicker.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, store } from '#lib/store.svelte.ts';
	import { t } from '#lib/text.ts';
	import Tile from '#lib/Tile.svelte';

	const thisMonth = $derived(store.today.slice(0, 7));
	const month = $derived(chosen ?? thisMonth);
	const title = $derived(monthName(`${month}-01`));
	const [year, index] = $derived(month.split('-').map(Number));
	const days = $derived(daysOf(month));
	const blanks = $derived((new Date(year, index - 1, 1).getDay() - settings.weekStart + 7) % 7);

	// The tapped day, or the last logged one. A tapped day without an entry counts as soon as it has one.
	const shown = $derived([picked, ...days.toReversed()].find((day) => day && day <= store.today && day.startsWith(month) && entries.has(day)));
	const entry = $derived(shown && entries.get(shown));

	const scale = $derived(store.scales.find(({ id }) => id === lens));
	const icon = $derived(store.icons.get(lens));
	const used = $derived(new Set([lens, ...[...entries.values()].flatMap((e) => e.icons)])); // the chosen one stays in the list, even without a day

	/** What a day has under the lens, in words, or nothing without a value. 'None' is a value. */
	function value(entry?: Entry) {
		if (icon) return entry?.icons.includes(icon.id) ? icon.label : undefined;
		if (!scale) return entry?.mood && t(MOODS[entry.mood]);
		const level = entry?.scales[scale.id];
		return level === undefined ? undefined : `${scale.name} ${t(LEVELS[level]).toLowerCase()}`;
	}

	const tally = $derived.by(() => {
		const logged = days.flatMap((day) => entries.get(day) ?? []);
		if (icon) return t('{name} on {days}', { name: icon.label, days: dayCount(logged.filter((e) => e.icons.includes(icon.id)).length) });
		if (!scale) return '';
		const levels = logged.map((e) => e.scales[scale.id] ?? 0);
		const severe = levels.filter((level) => level === 3).length;
		return t('{name} on {days}', { name: scale.name, days: dayCount(levels.filter(Boolean).length) }) + (severe ? t(', severe on {n}', { n: severe }) : '');
	});

	let looking = $state(false);
	function look(through: string) {
		lens = through;
		looking = false;
	}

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

<Backdrop />
<Header>
	{#snippet left()}
		<button class="lens" aria-label={t('Show on calendar: {name}', { name: icon?.label ?? scale?.name ?? t('Mood') })} onclick={() => (looking = true)}>
			<span>
				<i>{#if icon}<img src="/icons/{icon.image}.svg" alt="" />{:else if scale}<b style:background="var(--{scale.colour}-2)"></b>{:else}<Bean mood={4} />{/if}</i>
				<Glyph name="down" size={16} />
			</span>
		</button>
	{/snippet}
	<button class="month" onclick={() => (choosing = true)}>{title} <Glyph name="down" size={16} /></button>
	{#snippet right()}<Fortune />{/snippet}
</Header>

<a class="support" href="/support">♡ {t('Calm & support')}</a>
{#if iPhone || entries.size >= 3}<InstallCard />{/if}

<div class="sides">
<div role="group" aria-label={title} ontouchstart={(e) => (finger = e.touches.length === 1 ? e.touches[0] : undefined)} ontouchend={(e) => swipe(e.changedTouches[0])}>
	<div class="week" aria-hidden="true">
		{#each weekdays(settings.weekStart) as day (day)}<span>{day}</span>{/each}
	</div>
	{#key month}
		<div class={['grid', direction && 'slide']} style:--direction={direction}>
			{#each days as day, i (day)}
				{const entry = $derived(entries.get(day))}
				{const level = $derived(scale && entry?.scales[scale.id])}
				{const text = $derived(value(entry))}
				<button
					class={{ picked: day === shown, today: day === store.today }}
					style:grid-column-start={i ? undefined : blanks + 1}
					aria-label={longDate(day) + (entry ? `, ${text ?? t('logged')}` : '')}
					aria-current={day === store.today ? 'date' : undefined}
					aria-pressed={entry ? day === shown : undefined}
					disabled={day > store.today}
					onclick={() => tap(day)}
				>
					<i class={{ blank: !text, logged: entry && !icon && !scale }}>
						{#if icon}{#if text}<img src="/icons/{icon.image}.svg" alt="" />{/if}
						{:else if scale}{#if level !== undefined}<Level colour={scale.colour} {level} />{/if}
						{:else if entry?.mood}<Bean mood={entry.mood} />{/if}
					</i>
					<span>{i + 1}</span>
				</button>
			{/each}
		</div>
	{/key}
</div>

<div>
{#if entry}
	{#if tally}<p class="tally">{tally}</p>{/if}
	<svg class="sprout" viewBox="0 0 30 18" aria-hidden="true">
		<path d="M15 18v-7" stroke="#62ad75" stroke-width="2" />
		<path d="M15 12C6 13 2 8 1 3c8-1 13 2 14 9z" fill="#62ad75" />
		<path d="M15 11c0-6 5-10 13-9-1 6-5 10-13 9z" fill="#8cc78f" />
	</svg>
	<DayCard {entry} />
{:else}
	<p class="empty">{t(entries.size ? 'Nothing logged this month.' : 'Tap the picture below to log your first day.')}</p>
{/if}
</div>
</div>

<Sheet bind:open={choosing} title={t('Go to month')}><MonthPicker {month} onpick={show} /></Sheet>

<Sheet bind:open={looking} title={t('Show on calendar')}>
	<div class="lenses">
		<button aria-pressed={lens === 'mood'} onclick={() => look('mood')}><Bean mood={4} />{t('Mood')}</button>
		{#each store.scales.filter(({ hidden }) => !hidden) as { id, name, colour } (id)}
			<button aria-pressed={lens === id} onclick={() => look(id)}><Level {colour} level={2} />{name}</button>
		{/each}
	</div>
	{#each store.blocks as block (block.id)}
		{const icons = $derived(block.icons.filter(({ id }) => used.has(id)))}
		{#if icons.length}
			<h3>{block.name}</h3>
			<div class="tiles">
				{#each icons as { id, image, label } (id)}
					<div class={{ on: lens === id }}><Tile {image} {label} on pressed={lens === id} onclick={() => look(id)} /></div>
				{/each}
			</div>
		{/if}
	{/each}
</Sheet>

<style>
	.support { display: block; width: fit-content; min-height: 44px; padding: 10px 12px; margin: 0 auto; border-radius: 99px; color: var(--accent-text); font-size: 0.81rem; font-weight: 600; text-decoration: none; }
	button { padding: 0; border: 0; background: none; }
	.month { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 10px; }
	.lens { display: grid; place-items: center; min-height: 44px; color: var(--muted); }
	.lens span { display: flex; justify-content: center; align-items: center; gap: 2px; width: 54px; height: 32px; border-radius: 99px; background: var(--card); }
	.lens i { display: grid; place-items: center; width: 22px; }
	.lens img { width: 22px; }
	.lens b { width: 18px; height: 18px; border-radius: 50%; }
	.week, .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
	.week { margin-top: 10px; color: var(--muted); font-size: min(0.75rem, 5vw); text-align: center; }
	.grid { row-gap: 10px; margin-top: 12px; }
	.slide { animation: slide 0.18s ease-out; }
	@keyframes slide { from { opacity: 0; transform: translateX(calc(var(--direction) * 32px)); } }

	.grid button { display: grid; justify-items: center; align-content: start; gap: 5px; }
	.grid button:disabled { opacity: 0.55; cursor: default; }
	.grid i { --size: 100%; display: grid; place-items: center; width: min(43px, 100% - 4px); aspect-ratio: 1; }
	@media (min-width: 30em) { .grid i { width: min(52px, 100% - 4px); } }
	.grid i:has(img) { border-radius: 50%; background: var(--tile-on); box-shadow: inset 0 0 0 1.5px var(--tile-ring); }
	.grid img { width: 60%; }
	.grid span { padding: 0 8px; border-radius: 9px; color: var(--muted); font-size: 0.72rem; font-weight: 500; }
	.blank { border-radius: 50%; background: var(--day-empty); }
	.today .blank { background: var(--card); box-shadow: inset 0 0 0 2.5px var(--accent); }
	.blank.logged::after { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
	.picked span { background: var(--faint); color: var(--text); }
	.today span { background: var(--accent-strong); color: var(--on-accent); font-weight: 650; }

	.tally { margin: 14px 0 0; color: var(--muted); font-size: 0.81rem; text-align: center; }
	.sprout { display: block; width: 28px; margin: 16px 0 -12px 28px; }

	.lenses { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
	.lenses button { display: grid; justify-items: center; align-content: start; gap: 5px; padding: 8px 0; border-radius: 12px; color: var(--muted); font-size: 0.72rem; overflow-wrap: anywhere; }
	.lenses :global(svg) { width: 38px; }
	.lenses [aria-pressed='true'], .tiles .on { background: var(--soft); }
	.lenses [aria-pressed='true'] { color: var(--soft-text); font-weight: 600; }
	@media (max-width: 340px) { .lenses { margin: 0 -8px; } } /* room for 'Depressed' */
	h3 { margin: 18px 0 12px; overflow-wrap: anywhere; font-size: 0.875rem; font-weight: 650; }
	.tiles .on { margin: -6px -3px; padding: 6px 3px; border-radius: 12px; }
</style>
