<script lang="ts">
	import { onDestroy } from 'svelte';
	import Glyph from '#lib/Glyph.svelte';
	import { t } from '#lib/text.ts';
	/** Four dots and the digits. `onpin` gets the four digits, and returns what to say if they aren't accepted. */
	let { title, onpin }: { title: string; onpin: (pin: string) => string | void } = $props();

	const LENGTH = 4;
	let pin = $state('');
	let message = $state('');
	let timer = 0;
	onDestroy(() => clearTimeout(timer)); // someone who closes the sheet right after the last digit didn't want this PIN
	let wrong = $state(0); // counts up, so the dots shake each time

	function press(digit: string) {
		if (pin.length === LENGTH) return;
		pin += digit;
		message = '';
		if (pin.length === LENGTH) timer = window.setTimeout(done, 120); // so the last dot is seen
	}
	/** Not after the last digit, or three digits could become the PIN. */
	function erase() {
		if (pin.length < LENGTH) pin = pin.slice(0, -1);
	}
	function done() {
		const answer = onpin(pin);
		pin = '';
		if (!answer) return;
		message = answer;
		wrong++;
	}
	let pad: HTMLElement;
	function type(e: KeyboardEvent) {
		if (!pad.closest('dialog')!.contains(document.activeElement)) return; // another one, such as the lock, lies on top
		if (/^\d$/.test(e.key)) press(e.key);
		else if (e.key === 'Backspace') {
			e.preventDefault(); // it can also mean 'go back' in WebKit
			erase();
		}
	}
</script>

<svelte:window onkeydown={type} />

<div bind:this={pad} class="pad" role="group" aria-label={title}>
	<h2 tabindex="-1" {@attach (h2) => h2.focus()}>{title}</h2>
	{#key wrong}
		<div class={['dots', { shake: wrong }]} role="img" aria-label={t('{n} of {total} digits', { n: pin.length, total: LENGTH })}>{#each { length: LENGTH }, i}<i class={{ on: i < pin.length }}></i>{/each}</div>
	{/key}
	<p role="status">{message}</p>
	<div class="keys">
		{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as digit (digit)}<button type="button" onclick={() => press(digit)}>{digit}</button>{/each}
		<button type="button" class="delete" aria-label={t('Delete')} disabled={!pin} onclick={erase}><Glyph name="left" size={26} /></button>
	</div>
</div>

<style>
	.pad { display: grid; justify-items: center; }
	h2 { margin: 0; outline: none; font-size: 1.06rem; font-weight: 650; text-align: center; }
	.dots { display: flex; gap: 18px; margin-top: 20px; }
	i { width: 15px; height: 15px; border: 2px solid var(--accent); border-radius: 50%; }
	.on { background: var(--accent); }
	.shake { animation: shake 0.3s; }
	@keyframes shake { 25% { transform: translateX(-9px); } 75% { transform: translateX(9px); } }
	p { min-height: 1.4em; margin: 12px 0; color: var(--muted); font-size: 0.875rem; text-align: center; }
	.keys { display: grid; grid-template-columns: repeat(3, 72px); gap: 12px 22px; }
	button { display: grid; place-items: center; height: 60px; padding: 0; border: 0; border-radius: 30px; background: var(--key, var(--tile)); font-size: 1.5rem; font-weight: 500; }
	button:active { background: var(--soft); }
	button:nth-child(10) { grid-column: 2; }
	.delete { background: none; color: var(--muted); }
	.delete:disabled { opacity: 0; }
	@media (max-height: 560px) { button { height: 48px; } .keys { row-gap: 8px; } }
</style>
