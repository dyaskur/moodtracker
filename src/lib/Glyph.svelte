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
		share: 'M12 15V3M8 6.5l4-4 4 4M8.5 10H5.5v11h13V10h-3',
		print: 'M7 8.5V3.5h10v5M7 17.5H4v-9h16v9h-3M7 14h10v6.5H7z',
		add: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM12 8.5v7M8.5 12h7',
		bulb: 'M9 15.5c0-2-3-3.3-3-7a6 6 0 0 1 12 0c0 3.7-3 5-3 7zM9.5 19h5M11 22h2',
		letter: 'M5 7V4.5h14V7M12 4.5v15M9 19.5h6',
		eye: 'M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-5.8 6.5-9.5 6.5S5 16.5 2.5 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
		pencil: 'M5 19l1-4L16 5l3 3L9 18z',
		cloud: 'M7.2 18.5h10a4.1 4.1 0 0 0 .7-8.1 6 6 0 0 0-11.4-.9 4.6 4.6 0 0 0 .7 9z',
		sync: 'M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6M18.3 3.4v4.2h-4.2M5.7 20.6v-4.2h4.2',
		pause: 'M9 6.5v11M15 6.5v11',
		alert: 'M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 7.8v4.8M12 16v.01',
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
