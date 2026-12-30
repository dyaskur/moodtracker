<script lang="ts">
	import { COLOURS, type Colour, type Tint } from './colours.ts';
	import Glyph from './Glyph.svelte';
	import { settings } from './settings.svelte.ts';
	import { t } from './text.ts';
	/** The app's colour: a few that are ready, and one the person mixes. The whole app shows it at once. */
	const list = $derived<({ id: Colour; name: string } & Tint)[]>([
		...Object.entries(COLOURS).map(([id, { name, hue, strength }]) => ({ id: id as Colour, name: t(name), hue, strength })),
		{ id: 'own', name: t('Your own'), ...settings.ownColour }
	]);
	function mix(change: Partial<Tint>) {
		settings.ownColour = { ...settings.ownColour, ...change };
		settings.colour = { id: 'own', ...settings.ownColour };
	}
	const rainbow = Array.from({ length: 13 }, (_, i) => `oklch(0.67 0.13 ${i * 30})`).join(', ');
</script>

<div class="colours" role="radiogroup" aria-label={t('App color')}>
	{#each list as { id, name, hue, strength } (id)}
		<label>
			<input class="visually-hidden" type="radio" name="colour" checked={settings.colour.id === id} onchange={() => (settings.colour = { id, hue, strength })} />
			<span data-colour={id} style:--hue={hue} style:--strength={strength} aria-hidden="true"><i><b></b><b></b></i><em>{#if settings.colour.id === id}<Glyph name="tick" size={18} />{/if}</em></span>
			{name}
		</label>
	{/each}
</div>

{#if settings.colour.id === 'own'}
	<label class="slider">{t('Color')}
		<input type="range" min="0" max="359" value={settings.ownColour.hue} oninput={(e) => mix({ hue: e.currentTarget.valueAsNumber })} style:--track="linear-gradient(90deg, {rainbow})" />
	</label>
	<label class="slider">{t('Color strength')}
		<input type="range" min="0" max="1.4" step="0.05" value={settings.ownColour.strength} oninput={(e) => mix({ strength: e.currentTarget.valueAsNumber })}
			style:--track="linear-gradient(90deg, oklch(0.67 0 0), oklch(0.67 0.182 {settings.ownColour.hue}))" />
	</label>
{/if}
<p class="note">{t('Moods keep their colors, which you choose under "Mood theme". This color is for this device only.')}</p>

<style>
	.colours { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(4.6rem, 100%), 1fr)); gap: 12px 8px; }
	.colours label { display: grid; justify-items: center; gap: 6px; font-size: 0.78rem; text-align: center; overflow-wrap: anywhere; cursor: pointer; }
	/* A small page with a card on it and a button below */
	span { display: grid; align-content: space-between; width: 100%; max-width: 84px; height: 84px; padding: 8px; border: 1px solid var(--faint); border-radius: 16px; background: var(--bg); }
	i { display: grid; gap: 5px; padding: 8px; border-radius: 8px; background: var(--card); }
	b { height: 5px; border-radius: 3px; background: var(--accent); }
	b + b { width: 60%; background: var(--faint); }
	em { display: grid; place-items: center; height: 24px; border-radius: 8px; background: var(--accent-strong); color: var(--on-accent); }
	:checked + span { outline: 2.5px solid var(--accent-strong); outline-offset: 2px; }
	:focus-visible + span { outline: 2.5px solid var(--accent-text); outline-offset: 4px; }
	.slider { display: grid; gap: 4px; margin-top: 16px; font-size: 0.875rem; }
	.slider input { width: 100%; height: 44px; margin: 0; background: none; appearance: none; touch-action: pan-y; }
	.slider input::-webkit-slider-runnable-track { height: 14px; border-radius: 7px; background: var(--track); }
	.slider input::-moz-range-track { height: 14px; border-radius: 7px; background: var(--track); }
	.slider input::-webkit-slider-thumb { width: 28px; height: 28px; margin-top: -7px; border: 3px solid #fff; border-radius: 50%; background: var(--accent-strong); box-shadow: 0 1px 4px #0006; appearance: none; }
	.slider input::-moz-range-thumb { width: 22px; height: 22px; border: 3px solid #fff; border-radius: 50%; background: var(--accent-strong); box-shadow: 0 1px 4px #0006; }
	p.note { margin: 18px 0 0; color: var(--muted); font-size: 0.81rem; }
</style>
