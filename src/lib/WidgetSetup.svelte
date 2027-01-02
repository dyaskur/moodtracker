<script lang="ts">
	import Bean from './Bean.svelte';
	import { addDays, weekday } from './dates.ts';
	import { MOODS, newId, type Mood } from './db.ts';
	import Glyph from './Glyph.svelte';
	import { HomeWidget } from './home-widget.ts';
	import Sheet from './Sheet.svelte';
	import { settings } from './settings.svelte.ts';
	import { entries, store } from './store.svelte.ts';
	import { showsMood, widgetSnapshot, type WidgetKind } from './widget.ts';
	import { t, type Text } from './text.ts';

	const WIDGETS: { kind: WidgetKind; name: Text; size: string; desc: Text }[] = [
		{ kind: 'checkin', name: 'Mood check-in', size: '4×1', desc: 'Tap any of the five moods to check in.' },
		{ kind: 'badge', name: 'Mood badge', size: '1×1 · 2×1', desc: "Compact tile for today's mood (1×1 or 2×1)." },
		{ kind: 'goals', name: 'Daily goals', size: '4×2', desc: "View and check off today's daily goals." },
		{ kind: 'strip', name: 'Mood history', size: '4×1 · 4×2', desc: 'Last 7 days, or resize taller for 28 days.' },
		{ kind: 'quick', name: 'Quick log', size: '4×1 · 2×2', desc: 'Jump straight to mood, meds, sleep, or a note.' }
	];

	const SAMPLE_STRIP: (Mood | 0)[] = [4, 5, 3, 4, 2, 5, 0];
	const SAMPLE_GOALS = [
		{ emoji: '💧', name: 'drink water' as Text, done: true },
		{ emoji: '👟', name: 'walk' as Text, done: false },
		{ emoji: '📖', name: 'reading' as Text, done: false }
	];

	let open = $state(false);
	let result = $state<'asked' | 'refused'>();

	const snap = $derived(widgetSnapshot(store.today, entries, store.blocks, showsMood(settings), settings.beans));
	const previewMood = $derived((snap.logged && snap.mood ? snap.mood : 0) as Mood | 0);
	const previewGoals = $derived(
		snap.goals.length
			? snap.goals.slice(0, 3).map(({ emoji, name, done }) => ({ emoji: emoji || '🌱', name, done }))
			: SAMPLE_GOALS.map(({ emoji, name, done }) => ({ emoji, name: t(name), done }))
	);
	const previewGoalsTotal = $derived(snap.goals.length || SAMPLE_GOALS.length);
	const previewGoalsDone = $derived(
		snap.goals.length ? snap.goals.filter((g) => g.done).length : SAMPLE_GOALS.filter((g) => g.done).length
	);
	const previewStrip = $derived.by(() => {
		const recent = snap.history.slice(-7);
		const hasAny = recent.some((d) => d.logged);
		return recent.map((d, i) => ({
			label: weekday(d.date).slice(0, 1).toUpperCase(),
			logged: hasAny ? d.logged : SAMPLE_STRIP[i] > 0,
			mood: (hasAny ? d.mood : (snap.showMood ? SAMPLE_STRIP[i] : 0)) as Mood | 0,
			today: i === recent.length - 1,
			date: addDays(store.today, i - 6)
		}));
	});

	async function add(kind: WidgetKind) {
		result = undefined;
		try { result = (await HomeWidget.add({ kind })).asked ? 'asked' : 'refused'; } catch { result = 'refused'; }
	}
</script>

<section class="card">
	<button onclick={() => { result = undefined; open = true; }}>{t('Home Screen widget')} <span><Glyph name="right" size={18} /></span></button>
</section>

<section class="card">
	<label>Wear OS <input type="checkbox" role="switch" checked={!!settings.wearChannel} onchange={(e) => { settings.wearChannel = e.currentTarget.checked ? newId() : ""; }} /></label>
	<p class="note">{t("Share daily goals and check-ins with paired watches. The Home Screen widget setting controls mood visibility. Open and unlock this app to import changes. Turning this off discards pending watch changes.")}</p>
</section>

<Sheet bind:open title={t('Home Screen widget')}>
	<label class="toggle">{t("Show today's mood")} <input type="checkbox" role="switch" checked={showsMood(settings)} onchange={(e) => { settings.widgetMood = e.currentTarget.checked; }} /></label>
	<p class="note left">{t(showsMood(settings) ? 'Anyone who sees your Home Screen can see it, even with a PIN lock.' : 'Mood values are hidden, while daily goals and which days you logged still show.')}</p>

	{#if result}
		<div class="status">
			<p role="status">{t(result === 'asked'
				? 'Confirm when your phone asks, then look on your Home Screen.'
				: "Your Home Screen app doesn't let apps add widgets. Hold an empty area of the Home Screen, then choose Widgets and StarMood.")}</p>
			{#if result === 'asked'}
				<p>{t('Nothing happened? On Xiaomi, Redmi and POCO phones, open the app settings, choose Other permissions, allow Home screen shortcuts, then try again.')}</p>
				<button class="quiet" onclick={() => HomeWidget.openSettings()}>{t('Open app settings')}</button>
			{/if}
		</div>
	{/if}

	<div class="widgets">
		{#each WIDGETS as item (item.kind)}
			<article class="widget-card">
				<div class="widget-head">
					<div class="widget-meta">
						<div class="widget-title">
							<strong>{t(item.name)}</strong>
							<span class="size">{item.size}</span>
						</div>
						<small>{t(item.desc)}</small>
					</div>
					<button type="button" class="add-btn" onclick={() => add(item.kind)}>{t('Add')}</button>
				</div>

				<div class="preview-stage" aria-hidden="true">
					{#if item.kind === 'checkin'}
						<div class="mock mock-checkin">
							<div class="mock-title">{snap.logged ? (previewMood ? `${t('Today')}: ${t(MOODS[previewMood])}` : t('Logged ✓')) : t('How was your day?')}</div>
							<div class="mock-beans">
								{#each [5, 4, 3, 2, 1] as const as m (m)}
									<span class={['mock-bean', { dim: !!previewMood && previewMood !== m }]}><Bean mood={m} /></span>
								{/each}
							</div>
						</div>
					{:else if item.kind === 'badge'}
						<div class="mock-pair">
							<div class="mock mock-badge-sq">
								<span class="mock-badge-icon">
									{#if previewMood}<Bean mood={previewMood} />
									{:else if snap.logged}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" style:fill="var(--accent-strong)"/><path d="M8.2 12.2l2.6 2.6 5-5" fill="none" style:stroke="var(--on-accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
									{:else}<svg viewBox="0 0 100 100"><path d="M50 12L61.5 36.5L88 40L68.5 58.5L73.5 85L50 72L26.5 85L31.5 58.5L12 40L38.5 36.5z" style:fill="var(--soft)" style:stroke="var(--accent-strong)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>{/if}
								</span>
								<span class="mock-badge-lbl">{previewMood ? t(MOODS[previewMood]) : snap.logged ? t('Logged ✓') : t('Check in')}</span>
							</div>
							<div class="mock mock-badge-wide">
								<span class="mock-badge-icon">
									{#if previewMood}<Bean mood={previewMood} />
									{:else if snap.logged}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" style:fill="var(--accent-strong)"/><path d="M8.2 12.2l2.6 2.6 5-5" fill="none" style:stroke="var(--on-accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
									{:else}<svg viewBox="0 0 100 100"><path d="M50 12L61.5 36.5L88 40L68.5 58.5L73.5 85L50 72L26.5 85L31.5 58.5L12 40L38.5 36.5z" style:fill="var(--soft)" style:stroke="var(--accent-strong)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>{/if}
								</span>
								<div class="mock-badge-text">
									<span class="mock-sub">{t('Today')}</span>
									<span class="mock-main">{previewMood ? t(MOODS[previewMood]) : snap.logged ? t('Logged ✓') : t('Check in')}</span>
								</div>
							</div>
						</div>
					{:else if item.kind === 'goals'}
						<div class="mock mock-goals">
							<div class="mock-goals-head">
								<span>{t('Daily goals')}</span>
								<span class="mock-pill">{previewGoalsDone}/{previewGoalsTotal}</span>
							</div>
							{#each previewGoals as g, idx (idx)}
								<div class="mock-goal-row">
									<span class="mock-emoji">{g.emoji}</span>
									<span class={['mock-goal-name', { done: g.done }]}>{g.name}</span>
									<span class={['mock-check', { done: g.done }]}>{g.done ? '✓' : ''}</span>
								</div>
							{/each}
						</div>
					{:else if item.kind === 'strip'}
						<div class="mock mock-strip">
							{#each previewStrip as d (d.date)}
								<div class={['mock-day', { today: d.today }]}>
									<span class="mock-dow">{d.label}</span>
									<span class="mock-day-icon">
										{#if d.logged && d.mood}<Bean mood={d.mood} />
										{:else if d.logged}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" style:fill="var(--accent-strong)"/><path d="M8.5 12.2l2.4 2.4 4.7-4.8" fill="none" style:stroke="var(--on-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
										{:else}<span class="mock-empty-dot"></span>{/if}
									</span>
								</div>
							{/each}
						</div>
					{:else}
						<div class="mock mock-quick">
							<div class="mock-chip">
								<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.5 1.1 6.3L12 17.3l-5.6 3 1.1-6.3-4.6-4.5 6.3-.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>
								<span>{t('Mood')}</span>
							</div>
							<div class="mock-chip">
								<svg viewBox="0 0 24 24"><path d="M10.5 20.5l10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7zM8.5 8.5l7 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
								<span>{t('Meds')}</span>
							</div>
							<div class="mock-chip">
								<svg viewBox="0 0 24 24"><path d="M20.2 14.5A8.5 8.5 0 1 1 9.5 3.8a6.8 6.8 0 0 0 10.7 10.7z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
								<span>{t('Sleep')}</span>
							</div>
							<div class="mock-chip">
								<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5-11 11h-5v-5zM12.5 6.5l5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
								<span>{t('Note')}</span>
							</div>
						</div>
					{/if}
				</div>
			</article>
		{/each}
	</div>
</Sheet>

<style>
	.card { padding: 4px 16px; }
	.card button { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 52px; padding: 0; border: 0; background: none; color: inherit; font-size: 0.97rem; text-align: start; }
	label { display: flex; justify-content: space-between; align-items: center; min-height: 48px; }
	.note { margin: 0 0 16px; color: var(--muted); font-size: 0.81rem; }
	.note.left { text-align: left; }
	.card span { color: var(--muted); }

	.status { margin-bottom: 14px; padding: 12px; border-radius: 14px; background: var(--inset); border: 1px solid var(--line); }
	.status p { margin: 0 0 8px; font-size: 0.84rem; text-align: left; }
	.status p:last-child { margin-bottom: 0; }

	.widgets { display: grid; gap: 12px; }
	.widget-card { display: grid; gap: 12px; padding: 14px; border-radius: 18px; background: var(--inset); border: 1px solid var(--line); }
	.widget-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
	.widget-meta { flex: 1; min-width: 0; }
	.widget-title { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.95rem; line-height: 1.25; }
	.size { font-size: 0.72rem; font-weight: 600; padding: 2px 7px; border-radius: 99px; background: var(--soft); color: var(--soft-text); white-space: nowrap; }
	.widget-meta small { display: block; margin-top: 3px; color: var(--muted); font-size: 0.8rem; line-height: 1.35; }
	.add-btn { flex: none; width: auto; min-height: 36px; padding: 0 16px; border: 0; border-radius: 99px; background: var(--accent-strong); color: var(--on-accent); font-size: 0.84rem; font-weight: 650; white-space: nowrap; }

	.preview-stage { display: flex; justify-content: center; padding: 10px; border-radius: 14px; background: var(--bg); }

	/* Live themed miniature previews matching the Android widgets' synced mood theme, app colour & light/dark palette */
	.mock { width: 100%; border-radius: 18px; background: var(--card); color: var(--text); border: 1px solid var(--line); box-shadow: 0 2px 8px #0002; }

	.mock-checkin { padding: 8px 10px 6px; text-align: center; }
	.mock-title { font-size: 0.76rem; font-weight: 700; margin-bottom: 4px; }
	.mock-beans { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; align-items: center; }
	.mock-bean { display: block; width: 100%; max-width: 38px; margin: 0 auto; }
	.mock-bean.dim { opacity: 0.28; }

	.mock-pair { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; }
	.mock-badge-sq { flex: none; width: 68px; height: 68px; padding: 7px 6px 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
	.mock-badge-sq .mock-badge-icon { width: 34px; height: 34px; display: block; }
	.mock-badge-lbl { font-size: 0.65rem; font-weight: 700; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
	.mock-badge-wide { flex: 1; max-width: 170px; height: 68px; padding: 8px 12px; display: flex; align-items: center; gap: 10px; }
	.mock-badge-wide .mock-badge-icon { width: 38px; height: 38px; flex: none; display: block; }
	.mock-badge-text { min-width: 0; display: flex; flex-direction: column; }
	.mock-sub { font-size: 0.68rem; color: var(--muted); line-height: 1.1; }
	.mock-main { font-size: 0.84rem; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

	.mock-goals { padding: 10px 12px; display: grid; gap: 6px; }
	.mock-goals-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.78rem; font-weight: 700; }
	.mock-pill { padding: 2px 8px; border-radius: 99px; background: var(--soft); color: var(--text); font-size: 0.68rem; }
	.mock-goal-row { display: flex; align-items: center; gap: 7px; font-size: 0.76rem; }
	.mock-emoji { width: 18px; text-align: center; }
	.mock-goal-name { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.mock-goal-name.done { color: var(--muted); }
	.mock-check { width: 18px; height: 18px; flex: none; border-radius: 50%; border: 2px solid var(--faint); display: grid; place-items: center; font-size: 0.65rem; font-weight: 700; color: var(--on-accent); }
	.mock-check.done { border-color: var(--accent-strong); background: var(--accent-strong); }

	.mock-strip { padding: 6px 8px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
	.mock-day { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 4px 2px; border-radius: 10px; }
	.mock-day.today { background: var(--soft); }
	.mock-dow { font-size: 0.64rem; font-weight: 700; color: var(--muted); }
	.mock-day.today .mock-dow { color: var(--text); }
	.mock-day-icon { width: 24px; height: 24px; display: grid; place-items: center; }
	.mock-empty-dot { width: 14px; height: 14px; border-radius: 50%; background: var(--faint); }

	.mock-quick { padding: 6px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
	.mock-chip { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 8px 4px; border-radius: 12px; background: var(--soft); color: var(--text); font-size: 0.68rem; font-weight: 700; }
	.mock-chip svg { width: 18px; height: 18px; color: var(--accent-strong); }
</style>
