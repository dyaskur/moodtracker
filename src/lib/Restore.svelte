<script lang="ts">
	import { readBackup, restore, type Backup } from '#lib/backup.ts';
	import { dayCount, mediumDate } from '#lib/dates.ts';
	import { lock } from '#lib/lock.svelte.ts';
	import { db } from '#lib/db.ts';
	import { savePreferences, settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { t } from '#lib/text.ts';
	/** The button that picks a backup file, and the question what to do with it. `fresh` is for a device without anything on it, where there is nothing to ask. */
	let { fresh = false, onrestored }: { fresh?: boolean; onrestored?: () => void } = $props();

	let busy = $state(false);
	let message = $state('');
	let backup = $state.raw<Backup>();
	let replacing = $state(false); // asked once more, because it can't be undone
	let asked = 0; // when that was, so a double tap doesn't answer it
	let boundAccount = $state<string>();
	const dates = $derived(backup?.entries.map(({ date }) => date).sort() ?? []);

	async function pick(input: HTMLInputElement) {
		const file = input.files![0];
		input.value = ''; // or picking the same file again would do nothing
		if (!file) return;
		busy = true;
		message = '';
		replacing = false;
		try {
			boundAccount = (await db.cloud.get('account'))?.accountId;
			backup = await readBackup(file);
		} catch (error) {
			message = (error as Error).message;
		}
		busy = false;
	}

	async function put(how: 'merge' | 'replace') {
		const chosen = backup!;
		busy = true;
		let committed = false;
		try {
			const refreshed = await restore(chosen, how, { accountId: boundAccount });
			committed = true;
			if (how === 'replace') Object.assign(settings, chosen.settings);
			settings.welcomed = true;
			await savePreferences(how === 'replace' ? ['theme', 'beans', 'weekStart', 'conditions', 'scales'] : []);
			if (!refreshed) {
				// The data committed, but the old screen is unsafe to edit. Persist settings before restarting it.
				localStorage.setItem('settings', JSON.stringify(settings));
				location.reload();
				return;
			}
			message = how === 'merge' ? t('Done. The backup is merged with what was here.') : t('Done. {days} restored.', { days: dayCount(chosen.entries.length) });
			onrestored?.();
		} catch (error) {
			if (error instanceof Error && error.message === 'cloud_binding_changed') {
				boundAccount = (await db.cloud.get('account'))?.accountId;
				replacing = false;
				busy = false;
				return;
			}
			console.error(error);
			message = committed ? t('The backup was restored, but this window could not refresh. Close and reopen the app.') : t("This backup doesn't fit here. Nothing was changed. Free some space on this device, then try again.");
		}
		busy = false;
		backup = undefined;
	}
</script>

<div>
	<input id="restore" class="visually-hidden" type="file" accept=".json,application/json" disabled={busy} onchange={(e) => pick(e.currentTarget)} />
	<label class="soft" for="restore">{t(busy ? 'One moment…' : 'Restore a backup')}</label>
</div>
{#if message}<p class="hint" role="alert">{message}</p>{/if}

<!-- Picking a file can take long enough for the app to lock, and a sheet that opens then would lie above the lock. It waits for the PIN instead. -->
<Sheet bind:open={() => !!backup && !lock.on, (open) => { if (!open && !busy && !lock.on) backup = undefined; }} title={t(replacing ? 'Replace everything?' : 'Restore this backup?')}>
	{#if backup}
		{#if boundAccount}<p role="alert">{t('This journal is linked to cloud sync, even if paused. Restored changes will also sync to your account and other devices when connected. Replacing removes days and safety-plan fields missing from the backup on those devices too.')}</p>{/if}
		{#if replacing}
			<p>{t('Everything that is on this device now will be gone, and the backup takes its place.')}</p>
			<button class="primary danger" disabled={busy} onclick={() => { if (performance.now() - asked > 500) put('replace'); }}>{t(busy ? 'One moment…' : 'Replace everything')}</button>
			<button class="quiet" disabled={busy} onclick={() => (replacing = false)}>{t('Go back')}</button>
		{:else}
			{const days = $derived(dayCount(backup.entries.length))}
			{const photos = $derived(backup.photos.size)}
			<p>
				<b>{photos ? t(photos === 1 ? '{days} and {n} photo' : '{days} and {n} photos', { days, n: photos }) : days}</b><br />
				{#if dates.length}{dates.length > 1 ? t('{start} to {end}', { start: mediumDate(dates[0]), end: mediumDate(dates.at(-1)!) }) : mediumDate(dates[0])}<br />{/if}
				{t('Saved on {date}', { date: mediumDate(backup.saved) })}
			</p>
			{#if fresh && !boundAccount}
				<button class="primary" disabled={busy} onclick={() => put('replace')}>{t(busy ? 'One moment…' : 'Restore')}</button>
			{:else}
				<button class="primary" disabled={busy} onclick={() => put('merge')}>{t(busy ? 'One moment…' : 'Merge')}</button>
				<p class="about">{t('Adds the backup to what is here. If a day is in both, the version you changed last stays.')}</p>
				<button class="soft" disabled={busy} onclick={() => { replacing = true; asked = performance.now(); }}>{t('Replace everything')}</button>
			{/if}
		{/if}
	{/if}
</Sheet>

<style>
	div { position: relative; }
	label { cursor: pointer; }
	:focus-visible + label { outline: 2.5px solid var(--accent-text); outline-offset: 2px; }
	:disabled { opacity: 0.6; cursor: default; }
	b { font-size: 1.06rem; font-weight: 650; }
	.about { margin: 8px 8px 4px !important; color: var(--muted); font-size: 0.81rem; }
</style>
