<script lang="ts">
	import { onDestroy } from 'svelte';
	import { PLAN_FIELDS } from '#lib/db.ts';
	import Header from '#lib/Header.svelte';
	import { plan, savePlan, store } from '#lib/store.svelte.ts';
	import { t, type Text } from '#lib/text.ts';

	const fields: Record<(typeof PLAN_FIELDS)[number], [Text, Text]> = {
		warning: ['My early warning signs', 'Changes in sleep, thoughts or energy I want to notice.'],
		grounding: ['What helps me feel grounded', 'Small steps, places or activities that help me through a difficult moment.'],
		contacts: ['People I can reach out to', 'Names, phone numbers and what I can ask them for.'],
		care: ['My doctor or therapist', 'Their contact details and where I can go for help.'],
		safer: ['Making my surroundings safer', 'Who can stay with me and help put dangerous items out of reach.']
	};
	let method = $state<'box' | '478'>('box');
	const phases = $derived(method === 'box' ? [4, 4, 4, 4] : [4, 7, 8]);
	const labels: Text[] = ['Breathe in', 'Hold gently', 'Breathe out', 'Rest'];
	let phase = $state(0);
	let left = $state(4);
	let cycles = $state(0);
	let running = $state(false);
	let finished = $state(false);
	let timer: ReturnType<typeof setInterval> | undefined;
	let until = 0;
	function stop() { clearInterval(timer); running = false; }
	function start() {
		stop(); phase = 0; cycles = 0; left = phases[0]; finished = false; running = true;
		until = performance.now() + left * 1000;
		timer = setInterval(() => {
			const now = performance.now();
			while (now >= until) {
				phase = (phase + 1) % phases.length;
				if (phase === 0 && ++cycles === 4) { stop(); finished = true; return; }
				until += phases[phase] * 1000;
			}
			left = Math.ceil((until - now) / 1000);
		}, 100);
	}
	onDestroy(stop);
</script>

<svelte:document onvisibilitychange={() => { if (document.hidden) stop(); }} />

<main>
	<Header back>{t('Calm & support')}</Header>
	<p class="intro">{t('Take this one moment at a time. Your plan and breathing guide work offline.')}</p>
	<div class="urgent card">
		<h2>{t('Need urgent help?')}</h2>
		<p>{t('If you are in immediate danger or might hurt yourself, contact local emergency services or go to the nearest emergency department. Ask someone you trust to stay with you.')}</p>
		<a class="text" href="#help">{t('Find someone to talk to')} ↓</a>
	</div>
	<div class="sides">
		<div>
			<section class="card breathing">
				<h2>{t('A moment to breathe')}</h2>
				<div class="tabs">
					{#each [['box', 'Box breathing'], ['478', '4-7-8 breathing']] as const as [id, name]}
						<button aria-pressed={method === id} onclick={() => { stop(); phase = 0; method = id; finished = false; }}>{t(name)}</button>
					{/each}
				</div>
				<p class="pattern">{phases.join(' · ')} · {t('Four cycles')}</p>
				<div class={['orb', { inhale: running && phase < 2 }]} style:--length="{phases[phase]}s" aria-hidden="true"><span>{running ? left : '♡'}</span></div>
				<p class="phase" role="status">{t(running ? labels[phase] : finished ? 'Back to your own rhythm' : 'Breathe at a comfortable pace')}</p>
				{#if running}<p class="pattern">{t('Cycle {n} of 4', { n: cycles + 1 })}</p>{/if}
				<button class="primary" onclick={() => running ? stop() : start()}>{t(running ? 'Stop breathing guide' : 'Start breathing guide')}</button>
				<p class="hint">{t('Never force or hold your breath if it feels uncomfortable. Stop if you feel dizzy or short of breath, and breathe normally. You can skip this exercise.')}</p>
			</section>
			<section id="help" class="card">
				<h2>{t('Find someone to talk to')}</h2>
				<p>{t('Choose where you are. Phone calls need a phone connection; websites and chat need internet. The app does not contact anyone for you.')}</p>
				<h3>Indonesia · Healing119.id</h3>
				<p>{t('Call 119, then choose extension 8 for emotional support. You can also open Healing119.id and choose WhatsApp. If you cannot connect and feel unsafe, go to the nearest emergency department.')}</p>
				<div class="links"><a href="tel:119">{t('Call 119 · choose 8')}</a><a href="https://healing119.id/" target="_blank" rel="noreferrer">Healing119.id ↗</a></div>
				<h3>{t('United States · 988 Lifeline')}</h3>
				<p>{t('In the US, call or text 988 for crisis support.')}</p>
				<div class="links"><a href="tel:988">{t('Call 988')}</a><a href="sms:988">{t('Text 988')}</a><a href="https://988lifeline.org/" target="_blank" rel="noreferrer">988 Lifeline ↗</a></div>
				<h3>{t('Other countries')}</h3>
				<a class="soft" href="https://findahelpline.com/" target="_blank" rel="noreferrer">{t('Find a helpline in your country')} ↗</a>
			</section>
		</div>
		<section class="card safety">
			<h2>{t('My safety plan')}</h2>
			<p>{t('Write this when you feel able, with someone you trust if that helps. Every change saves on this device and is included in backups.')}</p>
			{#each PLAN_FIELDS as id}
				<label><b>{t(fields[id][0])}</b><span>{t(fields[id][1])}</span>
					<textarea rows="3" value={plan.get(id) ?? ''} disabled={store.restoring} readonly={store.planConflict} oninput={(e) => savePlan(id, e.currentTarget.value)}></textarea>
				</label>
			{/each}
			<p class="hint">{t('Merging a backup keeps the safety-plan fields already on this device. Replacing everything replaces the plan too; older backups have no plan.')}</p>
		</section>
	</div>
</main>

<style>
	main { padding: env(safe-area-inset-top) var(--pad-right) calc(24px + env(safe-area-inset-bottom)) var(--pad-left); }
	.intro { margin: 8px 8px 16px; color: var(--muted); text-align: center; font-size: 0.9rem; }
	h2 { margin: 0; font-size: 1.06rem; }
	h3 { margin: 20px 0 6px; font-size: 0.94rem; }
	p { margin: 10px 0; font-size: 0.875rem; }
	.urgent { background: var(--soft); color: var(--soft-text); }
	.urgent a { display: inline-flex; align-items: center; }
	.pattern { color: var(--muted); text-align: center; }
	.orb { display: grid; place-items: center; width: 132px; height: 132px; margin: 30px auto; border-radius: 50%; background: var(--soft); color: var(--soft-text); transition: transform var(--length, 4s) linear; }
	.orb.inhale { transform: scale(1.15); }
	.orb span { font-size: 2rem; font-variant-numeric: tabular-nums; }
	.phase { min-height: 2.8em; display: grid; place-items: center; text-align: center; font-size: 1rem; font-weight: 600; }
	.links { display: flex; flex-wrap: wrap; gap: 8px; }
	.links a { display: inline-flex; align-items: center; min-height: 44px; padding: 6px 12px; border-radius: 12px; background: var(--soft); color: var(--soft-text); font-size: 0.875rem; text-decoration: none; }
	label { display: grid; gap: 6px; margin-top: 20px; font-size: 0.9rem; }
	label span { color: var(--muted); font-size: 0.81rem; }
	textarea { width: 100%; min-height: 90px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--inset); resize: vertical; }
	#help { scroll-margin-top: 16px; }
	@media (prefers-reduced-motion: reduce) { .orb.inhale { transform: none; } }
</style>
