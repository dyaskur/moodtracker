<script lang="ts">
	/** Something is going on. Only decoration: the text next to it says what. */
	let { size = 18 }: { size?: number } = $props();
</script>

<i style:width="{size}px" style:height="{size}px" aria-hidden="true"></i>

<style>
	/* A transform, which the browser keeps turning also while the page is busy. */
	i { flex: none; display: block; border: 2.5px solid color-mix(in srgb, currentColor 25%, transparent); border-top-color: currentColor; border-radius: 50%; animation: turn 0.8s linear infinite; }
	@keyframes turn { to { transform: rotate(1turn); } }
	@media (prefers-reduced-motion: reduce) { i { animation: none !important; } }
</style>
