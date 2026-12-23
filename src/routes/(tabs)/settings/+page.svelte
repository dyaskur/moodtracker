<script lang="ts">
	import { dev } from '$app/env';
	import Conditions from '#lib/Conditions.svelte';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { install } from '#lib/install.svelte.ts';
	import { alsoTrack, PRESETS } from '#lib/presets.ts';
	import { fillSample } from '#lib/sample.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { store } from '#lib/store.svelte.ts';

	let tracking = $state(false);
	function track(condition: string) {
		const on = settings.conditions.includes(condition);
		settings.conditions = Object.keys(PRESETS).filter((c) => (c === condition ? !on : settings.conditions.includes(c)));
		if (!on) alsoTrack(condition);
	}
</script>

<Header>Settings</Header>

<section class="card">
	<a href="/customize">Customize blocks <span><Glyph name="right" size={18} /></span></a>
	<a href="/medications">Medications <span>{store.meds.filter((m) => !m.until).length || ''}<Glyph name="right" size={18} /></span></a>
	<a href="/goals">Goals <span>{store.goals.length || ''}<Glyph name="right" size={18} /></span></a>
	<button onclick={() => (tracking = true)}>What I track <span>{settings.conditions.join(', ')}<Glyph name="right" size={18} /></span></button>
</section>

<section class="card">
	<div role="radiogroup" aria-label="Theme">
		Theme
		<div class="segments">
			{#each [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const as [value, text] (value)}
				<label><input class="visually-hidden" type="radio" name="theme" bind:group={settings.theme} {value} /><b>{text}</b></label>
			{/each}
		</div>
	</div>
	<div role="radiogroup" aria-label="Week starts on">
		Week starts on
		<div class="segments">
			{#each [[0, 'Sunday'], [1, 'Monday']] as const as [value, text] (value)}
				<label><input class="visually-hidden" type="radio" name="week" bind:group={settings.weekStart} {value} /><b>{text}</b></label>
			{/each}
		</div>
	</div>
</section>

{#if !install.done}
	<section class="card">
		<button onclick={() => install.ask()}>Install the app <span><Glyph name="right" size={18} /></span></button>
	</section>
{/if}

{#if dev}<button class="primary" onclick={() => fillSample(120)}>Fill 120 sample days</button>{/if}

<Sheet bind:open={tracking} title="What I track">
	<Conditions picked={settings.conditions} ontoggle={track} />
	<p class="note">Adding one shows its symptoms. Removing one hides nothing.</p>
</Sheet>

<style>
	.card { padding: 4px 16px; }
	.card > * { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 12px; width: 100%; min-height: 52px; padding: 0; border: 0; background: none; color: inherit; font-size: 0.97rem; text-align: start; text-decoration: none; }
	.card > * + * { border-top: 1px solid var(--line); }
	span { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; color: var(--muted); font-size: 0.875rem; }
	.segments { margin: 4px 0 4px auto; }
	.segments b { padding: 0 11px; }
	@media (max-width: 340px) { .segments b { padding: 0 7px; } } /* room for 'Week starts on' */
	.primary { margin-top: 12px; }
	.note { margin: 14px 0 0; color: var(--muted); font-size: 0.81rem; }
</style>
