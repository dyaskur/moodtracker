<script lang="ts">
	import { Capacitor } from '@capacitor/core';
	import { dev } from '$app/env';
	import Bean from '#lib/Bean.svelte';
	import Conditions from '#lib/Conditions.svelte';
	import Colours from '#lib/Colours.svelte';
	import { COLOURS } from '#lib/colours.ts';
	import CloudSync from '#lib/CloudSync.svelte';
	import { cloudAvailable } from '#lib/sync.ts';
	import Glyph from '#lib/Glyph.svelte';
	import Header from '#lib/Header.svelte';
	import { install } from '#lib/install.svelte.ts';
	import Languages from '#lib/Languages.svelte';
	import PrivacyLink from '#lib/PrivacyLink.svelte';
	import PinPad from '#lib/PinPad.svelte';
	import { alsoTrack, PRESETS } from '#lib/presets.ts';
	import { fillSample } from '#lib/sample.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import WidgetSetup from '#lib/WidgetSetup.svelte';
	import { THEMES, themeOf, type Theme } from '#lib/themes.ts';
	import { store } from '#lib/store.svelte.ts';
	import { named, t } from '#lib/text.ts';

	let locking = $state(false);
	let first = $state(''); // the new PIN, while it is asked for the second time
	let choosing = $state(false); // the sheet asks for a new PIN

	function openLock() {
		first = '';
		choosing = !settings.pin;
		locking = true;
	}
	function setPin(pin: string) {
		settings.pin = pin;
		settings.pinEnds = 0; // or a removal that was asked for the old PIN would take this one off
		locking = false;
	}
	function choosePin(pin: string) {
		if (!first) first = pin;
		else if (first === pin) {
			setPin(pin);
		} else {
			first = '';
			return t("That's a different PIN. Start again.");
		}
	}

	let decorating = $state(false);
	let colouring = $state(false);
	let tracking = $state(false);
	function track(condition: string) {
		const on = settings.conditions.includes(condition);
		settings.conditions = Object.keys(PRESETS).filter((c) => (c === condition ? !on : settings.conditions.includes(c)));
		if (!on) alsoTrack(condition);
	}
</script>

<Header>{t('Settings')}</Header>

<section class="card">
	<a href="/customize">{t('Customize blocks')} <span><Glyph name="right" size={18} /></span></a>
	<a href="/medications">{t('Medications')} <span>{store.meds.filter((m) => !m.until).length || ''}<Glyph name="right" size={18} /></span></a>
	{#if Capacitor.getPlatform() === 'android'}<a href="/notifications">{t('Notifications')} <span><Glyph name="right" size={18} /></span></a>{/if}
	<a href="/goals">{t('Goals')} <span>{store.goals.length || ''}<Glyph name="right" size={18} /></span></a>
	<button onclick={() => (tracking = true)}>{t('What I track')} <span>{settings.conditions.map(named).join(', ')}<Glyph name="right" size={18} /></span></button>
</section>

<section class="card">
	<div>{t('Language')} <Languages /></div>
	<div role="radiogroup" aria-label={t('Theme')}>
		{t('Theme')}
		<div class="segments">
			{#each [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const as [value, text] (value)}
				<label><input class="visually-hidden" type="radio" name="theme" bind:group={settings.theme} {value} /><b>{t(text)}</b></label>
			{/each}
		</div>
	</div>
	<button onclick={() => (colouring = true)}>{t('App color')} <span>{t(settings.colour.id === 'own' ? 'Your own' : COLOURS[settings.colour.id].name)}<Glyph name="right" size={18} /></span></button>
	<button onclick={() => (decorating = true)}>{t('Mood theme')} <span>{t(themeOf(settings.beans).name)}<Glyph name="right" size={18} /></span></button>
	<div role="radiogroup" aria-label={t('Week starts on')}>
		{t('Week starts on')}
		<div class="segments">
			{#each [[0, 'Sunday'], [1, 'Monday']] as const as [value, text] (value)}
				<label><input class="visually-hidden" type="radio" name="week" bind:group={settings.weekStart} {value} /><b>{t(text)}</b></label>
			{/each}
		</div>
	</div>
	<label>{t('Show days in a row')} <input type="checkbox" role="switch" bind:checked={settings.streak} /></label>
</section>

<section class="card">
	<a href="/backup">{t('Backup & export')} <span><Glyph name="right" size={18} /></span></a>
	<button onclick={openLock}>{t('PIN lock')} <span>{t(settings.pin ? 'On' : 'Off')}<Glyph name="right" size={18} /></span></button>
</section>

{#if Capacitor.getPlatform() === 'android'}<WidgetSetup />{/if}

{#if cloudAvailable}<CloudSync />{/if}

{#if !install.done}
	<section class="card">
		<button onclick={() => install.ask()}>{t('Install the app')} <span><Glyph name="right" size={18} /></span></button>
	</section>
{/if}

<p class="legal"><PrivacyLink /></p>

{#if dev}<button class="primary" onclick={() => fillSample(120)}>Fill 120 sample days</button>{/if}

<Sheet bind:open={locking} title={t('PIN lock')}>
	{#if choosing}
		<PinPad title={t(first ? 'Enter it once more' : 'Choose four digits')} onpin={choosePin} />
	{:else}
		<p>{t('The app asks for your PIN when it opens, and after a minute in the background.')}</p>
		<button class="soft" onclick={() => (choosing = true)}>{t('Change PIN')}</button>
		<button class="quiet" onclick={() => setPin('')}>{t('Turn off')}</button>
	{/if}
</Sheet>

<Sheet bind:open={colouring} title={t('App color')}><Colours /></Sheet>

<Sheet bind:open={decorating} title={t('Mood theme')}>
	<div class="themes" role="radiogroup" aria-label={t('Mood theme')}>
		{#each Object.keys(THEMES) as Theme[] as theme (theme)}
			<label data-beans={theme} style:--sky={THEMES[theme].scenery?.sky ?? 'var(--inset)'}>
				<input class="visually-hidden" type="radio" name="beans" bind:group={settings.beans} value={theme} />
				<b>{t(THEMES[theme].name)}<i><Glyph name="tick" size={18} /></i></b>
				<span>{#each [5, 4, 3, 2, 1] as const as mood (mood)}<Bean {mood} {theme} />{/each}</span>
			</label>
		{/each}
	</div>
</Sheet>

<Sheet bind:open={tracking} title={t('What I track')}>
	<Conditions picked={settings.conditions} ontoggle={track} />
	<p class="note">{t('Adding one shows its symptoms, and removing one hides none. While any is picked, Symptoms is on every day, unless you changed that in "Customize blocks".')}</p>
</Sheet>

<style>
	.card { padding: 4px 16px; }
	.card > * { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 12px; width: 100%; min-height: 52px; padding: 0; border: 0; background: none; color: inherit; font-size: 0.97rem; text-align: start; text-decoration: none; }
	.card > * + * { border-top: 1px solid var(--line); }
	span { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; color: var(--muted); font-size: 0.875rem; }
	.segments { margin: 4px 0 4px auto; }
	.segments b { padding: 0 11px; }
	@media (max-width: 340px) { .segments b { padding: 0 7px; } } /* room for 'Week starts on' */
	.themes { display: grid; gap: 10px; }
	.themes label { position: relative; padding: 12px 14px 14px; border-radius: 16px; background: var(--sky); cursor: pointer; }
	.themes label:has(:checked) { box-shadow: 0 0 0 2.5px var(--accent-strong); }
	.themes label:has(:focus-visible) { outline: 2.5px solid var(--accent-text); outline-offset: 4px; }
	.themes b { display: flex; justify-content: space-between; min-height: 24px; font-size: 0.906rem; font-weight: 600; }
	.themes b i { display: none; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--accent-strong); color: var(--on-accent); }
	.themes :checked + b i { display: grid; }
	.themes span { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin: 8px 0 0; }
	.legal { margin: 18px 0 0; text-align: center; font-size: 0.875rem; }
	.primary { margin-top: 12px; }
	.note { margin: 14px 0 0; color: var(--muted); font-size: 0.81rem; }
</style>
