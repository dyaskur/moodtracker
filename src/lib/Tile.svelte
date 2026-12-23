<script lang="ts">
	/** `on` gives it colour. A list where every tile has colour says which one is chosen with `pressed`, and null is for a tile that is only a button. */
	let { image, label, on = false, pressed = on, onclick }: { image: string; label: string; on?: boolean; pressed?: boolean | null; onclick?: () => void } = $props();
</script>

<button class={{ on }} aria-pressed={pressed} {onclick}>
	<i><img src="/icons/{image}.svg" alt="" /></i>
	<!-- Safari would split 'very talk-ative' instead of using the space, so only single words get hyphens. -->
	<span class={{ word: !label.includes(' ') }}>{label}</span>
</button>

<style>
	button { display: grid; justify-items: center; align-content: start; gap: 5px; width: 100%; padding: 0; border: 0; background: none; color: var(--muted); }
	i { display: grid; place-items: center; width: min(50px, 100%); aspect-ratio: 1; border-radius: 50%; background: var(--tile-off); }
	img { width: 60%; filter: grayscale(1) contrast(1.3) brightness(0.75); opacity: 0.42; }
	span { font-size: 0.7rem; line-height: 1.15; overflow-wrap: anywhere; }
	.word { hyphens: auto; }
	@media (max-width: 379px) { span { margin: 0 -2px; } } /* room for 'thoughts' and 'bersyukur' */
	@media (max-width: 340px) { span { font-size: 0.65rem; letter-spacing: -0.02em; } }
	.on { color: var(--text); font-weight: 550; }
	.on i { background: var(--tile-on); box-shadow: inset 0 0 0 1.5px var(--tile-ring); }
	.on img { filter: none; opacity: 1; }
</style>
