<script lang="ts">
	/** A fortune cookie, whole or broken in two. */
	let { open = false }: { open?: boolean } = $props();
</script>

<svg viewBox="0 0 200 130" class={{ open }} aria-hidden="true">
	<g class="left">
		<path class="dough" d="M100 12C56 12 16 44 18 92c1 19 23 27 38 14 14-13 28-23 44-23l-8-15 9-15-10-16z" />
		<path class="fold" d="M27 90c2-28 18-50 45-61-18 16-27 38-26 65 0 9-20 9-19-4z" />
	</g>
	<g class="right">
		<path class="dough" d="M100 12l-9 25 10 16-9 15 8 15c16 0 30 10 44 23 15 13 37 5 38-14 2-48-38-80-82-80z" />
		<path class="fold" d="M100 83c8-14 24-22 42-18-14 4-24 12-29 21-4-2-8-3-13-3z" />
	</g>
</svg>

<style>
	svg { display: block; width: 100%; overflow: visible; }
	.dough { fill: #f1c480; }
	.fold { fill: #dda359; }
	g { transform-origin: 100px 100px; transition: transform 0.35s ease-out; }
	.open .left { transform: translate(-22px, 6px) rotate(-14deg); }
	.open .right { transform: translate(22px, 6px) rotate(14deg); }
</style>
