<script lang="ts">
	import { makeBackup } from '#lib/backup.ts';
	import { toCsv } from '#lib/csv.ts';
	import { dayCount, mediumDate } from '#lib/dates.ts';
	import FileButtons from '#lib/FileButtons.svelte';
	import { size } from '#lib/files.ts';
	import Header from '#lib/Header.svelte';
	import Restore from '#lib/Restore.svelte';
	import { settings } from '#lib/settings.svelte.ts';
	import Sheet from '#lib/Sheet.svelte';
	import { entries, store } from '#lib/store.svelte.ts';

	let what = $state<'backup' | 'spreadsheet'>('backup');
	let open = $state(false);
	let file = $state.raw<File>(); // ready before its buttons show, because a browser only shares right after a tap
	let failed = $state(false);
	let restored = $state('');

	async function make(kind: typeof what) {
		what = kind;
		file = undefined;
		failed = false;
		open = true;
		try {
			const made = kind === 'backup' ? await makeBackup(settings) : new File([toCsv([...entries.values()], store.blocks)], `moodtracker-${store.today}.csv`, { type: 'text/csv' });
			if (what === kind) file = made;
		} catch (error) {
			console.error(error);
			failed = true;
		}
	}
	function saved() {
		if (what === 'backup') settings.backedUp = store.today;
		open = false;
	}
</script>

<main>
	<Header back>Backup & export</Header>

	<section class="card">
		<div class="title"><h2>Back up</h2></div>
		<p>Your days, photos, blocks, medications and goals in one file. Keep it somewhere safe: anyone who has it can read it.</p>
		<button class="primary" disabled={!entries.size} onclick={() => make('backup')}>Make a backup</button>
		<small>{settings.backedUp ? `Last backup: ${mediumDate(settings.backedUp)}` : 'No backup yet'}</small>
	</section>

	<section class="card">
		<div class="title"><h2>Restore</h2></div>
		<p>Brings a backup from another phone, browser or web address to this one.</p>
		<Restore onrestored={(backup) => { restored = `Done. ${dayCount(backup.entries.length)} restored.`; }} />
		<small role="status">{restored}</small>
	</section>

	<section class="card">
		<div class="title"><h2>Spreadsheet</h2></div>
		<p>One row per day, for Excel, Numbers or Google Sheets. It can't be restored.</p>
		<button class="soft" disabled={!entries.size} onclick={() => make('spreadsheet')}>Export a spreadsheet</button>
	</section>
</main>

<Sheet bind:open title={what === 'backup' ? 'Your backup' : 'Your spreadsheet'}>
	{#if file}
		<p>{file.name}<br /><span>{dayCount(entries.size)}, {size(file.size)}</span></p>
		<FileButtons {file} onsaved={saved} />
	{:else if failed}
		<p role="alert">That didn't work. Close other apps, then try again.</p>
	{:else}
		<p role="status">One moment…</p>
	{/if}
</Sheet>

<style>
	main { padding: env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom)); }
	section p { margin: 6px 0 14px; color: var(--muted); font-size: 0.875rem; }
	section .soft { margin-top: 0; }
	section :global(label.soft) { margin-top: 0; }
	button:disabled { opacity: 0.5; cursor: default; }
	small { display: block; margin-top: 10px; color: var(--muted); font-size: 0.78rem; text-align: center; }
	small:empty { display: none; }
	span { color: var(--muted); font-size: 0.875rem; }
</style>
