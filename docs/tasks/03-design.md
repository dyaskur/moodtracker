# 03 Design system

After this task the colours and shared parts exist, so every screen looks like the same app.

![All parts in use](../ref/mock-light.png)

## Look and feel

Copy DailyBean's calm: soft off-white background, white cards without borders, round shapes, a lot of space, and one green. Colour comes from what the person logged.

| Thing | Value |
| --- | --- |
| Page | 16 px side padding, at most 600 px wide, centred on larger screens. From 704 px (44em), so also on a small tablet held upright, the calendar, report and day page have two columns, at most 1000 px together |
| Card | 18 px corners, 16 px padding, 12 px apart |
| Title | 1.06 rem, weight 650 |
| Card title | 0.97 rem, weight 650 |
| Text | 0.9 to 1 rem; small labels 0.7 to 0.8 rem |
| Font | the phone's own (`system-ui`), so nothing is downloaded |
| Motion | 120 to 200 ms; a picked bean or icon grows to 1.08 and settles back |

White text on `--accent` is too faint to read (2.8:1). Use `--accent-strong` behind white text and `--accent-text` for green words.

## Files

`src/app.css`

```css
:root {
	color-scheme: light dark;

	/* Surfaces and text */
	--bg: light-dark(#f2f3ed, #1c1c1c);
	--card: light-dark(#ffffff, #282828);
	--text: light-dark(#333632, #edeeea);
	--muted: light-dark(#6a6e67, #a3a69f);
	--faint: light-dark(#d9dbd4, #4a4b48);
	--line: light-dark(#edeee8, #3a3b39);
	--inset: light-dark(#f7f8f4, #313330); /* fields and hints inside a card */

	/* Green. --accent is for shapes only; white text needs --accent-strong. */
	--accent: #55ac68;
	--accent-strong: #37844c;
	--accent-text: light-dark(#2e7d46, #7ccb8d);
	--soft: light-dark(#e5f2d6, #3c5744);
	--soft-text: light-dark(#2c7944, #b9e3c1);

	/* Beans: 5 great, 4 good, 3 okay, 2 bad, 1 awful */
	--mood-5: #fbe68d;
	--mood-4: #b7d68a;
	--mood-3: #60ae72;
	--mood-2: #3b7751;
	--mood-1: #6b7773;
	--ink: #1e1e1e; /* faces, and marks on coloured circles */
	--bean-off: light-dark(#f6f6f4, #3a3b39);
	--bean-off-ink: light-dark(#d4d6d0, #777777);
	--day-empty: light-dark(#e8eae6, #313234);

	/* Icon tiles */
	--tile: light-dark(#f0f0f0, #3a3b39);
	--tile-off: light-dark(#f0f0f0, #a9aca6);
	--tile-on: light-dark(#eef3e6, #e4eade);
	--tile-ring: light-dark(#dde8cc, transparent);

	/* Highs & lows: 1 mild, 2 moderate, 3 severe */
	--elevated-1: #fbd98a;
	--elevated-2: #f5b23d;
	--elevated-3: #d97f0e;
	--depressed-1: #b9d6f6;
	--depressed-2: #72aceb;
	--depressed-3: #3a70b5;
	--irritable-1: #f9c9c1;
	--irritable-2: #ef8e7f;
	--irritable-3: #c5503f;
	--anxious-1: #d8cef3;
	--anxious-2: #a78fdd;
	--anxious-3: #6d50b4;
	--level-0: light-dark(#c6cac1, #8c9189); /* 'none', once chosen */

	/* Sleep bars */
	--sleep: light-dark(#9cc7a6, #5e9a6c);
	--sleep-short: #f5b23d;
	--sleep-band: light-dark(#f1f6ea, #2f3530); /* the 7 to 9 hour band */
}

[data-theme='light'] { color-scheme: light; }
[data-theme='dark'] { color-scheme: dark; }

*, ::before, ::after { box-sizing: border-box; }

body {
	max-width: 600px;
	margin: 0 auto;
	background: var(--bg);
	color: var(--text);
	font-family: system-ui, sans-serif;
	line-height: 1.4;
	-webkit-tap-highlight-color: transparent;
}

button, input, textarea { font: inherit; color: inherit; }
button { cursor: pointer; touch-action: manipulation; }
:focus-visible { outline: 2.5px solid var(--accent-text); outline-offset: 2px; }

.card { margin-top: 12px; padding: 16px; border-radius: 18px; background: var(--card); }
.primary { width: 100%; min-height: 50px; border: 0; border-radius: 14px; background: var(--accent-strong); color: #fff; font-weight: 650; }
.tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px 6px; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

@media (prefers-reduced-motion: reduce) {
	*, ::before, ::after, ::backdrop { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

`src/lib/Bean.svelte`

```svelte
<script lang="ts">
	import type { Mood } from '#lib/db.ts';
	let { mood, off = false }: { mood: Mood; off?: boolean } = $props();
</script>

<svg viewBox="0 0 100 100" class={{ off }} style:--bean="var(--mood-{mood})" aria-hidden="true">
	<path class="body" d="M51 3c27 0 46 20 46 47 0 28-20 47-47 47C22 97 3 77 3 50 3 23 24 3 51 3z" />
	{#if mood === 5}
		<path d="M31 52q19 6 38 0q0 21-19 21t-19-21z" /><circle cx="35" cy="40" r="4" /><circle cx="65" cy="40" r="4" />
	{:else if mood === 4}
		<path class="line" d="M39 55q11 10 22 0" /><circle cx="35" cy="42" r="4" /><circle cx="65" cy="42" r="4" />
	{:else if mood === 3}
		<path class="line" d="M42 58h16" /><circle cx="35" cy="44" r="4" /><circle cx="65" cy="44" r="4" />
	{:else if mood === 2}
		<path class="line" d="M39 63q11-10 22 0" /><circle cx="35" cy="44" r="4" /><circle cx="65" cy="44" r="4" />
	{:else}
		<path class="line" d="M29 45l9-4M71 45l-9-4" /><path d="M32 69q1-17 18-17t18 17q-18-6-36 0z" /><path class="tear" d="M73 48q6 8 0 12q-6-4 0-12z" />
	{/if}
</svg>

<style>
	svg { display: block; width: 100%; fill: var(--ink); }
	.body { fill: var(--bean); }
	.line { fill: none; stroke: var(--ink); stroke-width: 4.5; stroke-linecap: round; stroke-linejoin: round; }
	.tear { fill: #cfe6f7; }
	.off { --bean: var(--bean-off) !important; --ink: var(--bean-off-ink); }
	.off .tear { fill: var(--bean-off-ink); }
</style>
```

`src/lib/Tile.svelte`

```svelte
<script lang="ts">
	let { image, label, on = false, onclick }: { image: string; label: string; on?: boolean; onclick?: () => void } = $props();
</script>

<button class={{ on }} aria-pressed={on} {onclick}>
	<i><img src="/icons/{image}.svg" alt="" /></i>
	<span>{label}</span>
</button>

<style>
	button { display: grid; justify-items: center; align-content: start; gap: 5px; width: 100%; padding: 0; border: 0; background: none; color: var(--muted); }
	i { display: grid; place-items: center; width: min(50px, 100%); aspect-ratio: 1; border-radius: 50%; background: var(--tile-off); }
	img { width: 60%; filter: grayscale(1) contrast(1.3) brightness(0.75); opacity: 0.42; }
	span { max-width: 100%; font-size: 0.7rem; line-height: 1.15; hyphens: auto; overflow-wrap: anywhere; }
	.on { color: var(--text); font-weight: 550; }
	.on i { background: var(--tile-on); box-shadow: inset 0 0 0 1.5px var(--tile-ring); }
	.on img { filter: none; opacity: 1; }
</style>
```

An icon that isn't picked is grey and faint, as in DailyBean. Long labels break inside the word instead of widening the grid.

`src/lib/Glyph.svelte`

```svelte
<script module lang="ts">
	const paths = {
		up: 'M6 15l6-6 6 6',
		down: 'M6 9l6 6 6-6',
		left: 'M15 5l-7 7 7 7',
		right: 'M9 6l6 6-6 6',
		plus: 'M12 5v14M5 12h14',
		minus: 'M5 12h14',
		close: 'M7 7l10 10M17 7L7 17',
		tick: 'M6 12.5l4 4 8-9',
		search: 'M4.5 11a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M16 16l4.5 4.5',
		pencil: 'M5 19l1-4L16 5l3 3L9 18z',
		more: 'M5 12a.6.6 0 1 0 .01 0M12 12a.6.6 0 1 0 .01 0M19 12a.6.6 0 1 0 .01 0',
		gear: 'M10.3 5.2L10.5 2.5L13.5 2.5L13.7 5.2L15.6 6L17.6 4.2L19.8 6.4L18 8.4L18.8 10.3L21.5 10.5L21.5 13.5L18.8 13.7L18 15.6L19.8 17.6L17.6 19.8L15.6 18L13.7 18.8L13.5 21.5L10.5 21.5L10.3 18.8L8.4 18L6.4 19.8L4.2 17.6L6 15.6L5.2 13.7L2.5 13.5L2.5 10.5L5.2 10.3L6 8.4L4.2 6.4L6.4 4.2L8.4 6zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'
	};
</script>

<script lang="ts">
	let { name, size = 20 }: { name: keyof typeof paths; size?: number } = $props();
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={paths[name]} /></svg>

<style>
	svg { display: block; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
```

`src/lib/Sheet.svelte`

```svelte
<script lang="ts">
	import type { Snippet } from 'svelte';
	let { open = $bindable(false), title, children }: { open?: boolean; title: string; children: Snippet } = $props();
	let dialog: HTMLDialogElement;

	$effect(() => {
		if (open) dialog.showModal();
		else dialog.close();
	});
</script>

<!-- A native dialog traps focus, closes on Escape and closes on Android's back button. A tap outside closes it too. -->
<dialog bind:this={dialog} aria-label={title} onclose={() => (open = false)} onclick={(e) => { if (e.target === dialog) dialog.close(); }}>
	{#if open}
		<div>
			<h2>{title}</h2>
			{@render children()}
		</div>
	{/if}
</dialog>

<style>
	dialog { width: min(100%, 480px); max-width: none; max-height: 85dvh; margin: auto auto 0; padding: 0; border: 0; border-radius: 22px 22px 0 0; background: var(--card); color: var(--text); overscroll-behavior: contain; }
	dialog[open] { animation: up 0.2s ease-out; }
	dialog::backdrop { background: #0006; }
	div { padding: 20px 16px calc(20px + env(safe-area-inset-bottom)); }
	h2 { margin: 0 0 12px; font-size: 1rem; text-align: center; }
	@keyframes up { from { transform: translateY(40%); opacity: 0; } }
</style>
```

`src/lib/back.ts`

```ts
import { goto } from '$app/navigation';

const atStart = history.length; // what is longer than this was opened in the app

/** Goes back to the screen the person came from, at the same scroll position, or to the calendar if there is none. */
export const goBack = () => ((window.navigation?.canGoBack ?? history.length > atStart) ? history.back() : goto('/')); // iPhones before iOS 26.2 only have the length
```

`src/lib/Header.svelte`

```svelte
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goBack } from '#lib/back.ts';
	import Glyph from '#lib/Glyph.svelte';
	let { children, back = false, left, right }: { children: Snippet; back?: boolean; left?: Snippet; right?: Snippet } = $props();
</script>

<header>
	<span>{#if back}<button aria-label="Back" onclick={goBack}><Glyph name="left" size={26} /></button>{:else}{@render left?.()}{/if}</span>
	<h1>{@render children()}</h1>
	<span class="right">{@render right?.()}</span>
</header>

<style>
	header { display: grid; grid-template-columns: 56px 1fr 56px; align-items: center; min-height: 52px; }
	h1 { margin: 0; font-size: 1.06rem; font-weight: 650; text-align: center; }
	.right { justify-self: end; }
	button { display: grid; place-items: center start; width: 44px; height: 44px; padding: 0; border: 0; background: none; }
</style>
```

## Steps

1. Add the files.
2. Make a temporary page, `src/routes/parts/+page.svelte`, that shows five beans on and off at 84, 44 and 22 px, ten tiles on and off, every glyph, a header with a back button, and a button that opens a sheet.
3. Add the short animation for a picked bean and tile.
4. Compare with [mock-light.png](../ref/mock-light.png) and [mock-dark.png](../ref/mock-dark.png), then delete the page.

## Done when

- [x] Beans, tiles and sheet match the pictures in light and dark.
- [x] The sheet closes with Escape and with a tap outside it, and it can be opened again afterwards.
- [x] At 320 px wide, a row of five tiles fits, "hallucinations" included.
- [x] With "reduce motion" on, nothing moves.
