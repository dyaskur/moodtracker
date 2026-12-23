<script lang="ts">
	import { parts, type Piece } from '#lib/markdown.ts';
	/** A note as it is meant to look. Its text is never read as HTML. */
	let { note }: { note: string } = $props();
</script>

{#snippet line(pieces: Piece[])}
	{#each pieces as { text, mark }, i (i)}{#if mark === 'bold'}<strong>{text}</strong>{:else if mark === 'italic'}<em>{text}</em>{:else}{text}{/if}{/each}
{/snippet}

{#each parts(note) as { kind, lines, start }, i (i)}
	{#if kind === 'list'}<ul>{#each lines as pieces, i (i)}<li>{@render line(pieces)}</li>{/each}</ul>
	{:else if kind === 'numbers'}<ol {start}>{#each lines as pieces, i (i)}<li>{@render line(pieces)}</li>{/each}</ol>
	{:else}
		<svelte:element this={{ heading: 'h4', quote: 'blockquote', text: 'p' }[kind]}>{#each lines as pieces, i (i)}{#if i}<br />{/if}{@render line(pieces)}{/each}</svelte:element>
	{/if}
{/each}

<style>
	h4, blockquote, p, ul, ol { margin: 0 0 10px; overflow-wrap: anywhere; }
	:last-child { margin-bottom: 0; }
	h4 { font-size: 1.06em; }
	blockquote { padding-left: 10px; border-left: 3px solid var(--accent); color: var(--muted); }
	ul, ol { padding-left: 1.4em; }
</style>
