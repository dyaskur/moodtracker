<script lang="ts">
	import { onMount } from 'svelte';
	import type { Entry } from './db.ts';
	import Photo from './Photo.svelte';
	import { settings } from './settings.svelte.ts';
	import { loadPhotos } from './sync.ts';
	import type { Data, Pending } from './sync-db.ts';
	import { t } from './text.ts';
	import { differences, photoDifference } from './versions.ts';
	/** What differs between this device and the cloud, side by side. */
	let { item, mine }: { item: Pending; mine: Data } = $props();

	const theirs = $derived(item.conflict!.data);
	const rows = $derived(mine && theirs ? differences(item.kind, mine, theirs) : []);
	const photos = $derived(photoDifference(item.kind, mine, theirs));
	const only = $derived(mine && theirs ? undefined : differences(item.kind, mine, theirs)); // the other version is a deletion
	let missing = $state(false);
	onMount(() => { if (photos) loadPhotos($state.snapshot(item) as Pending).catch(() => (missing = true)); });
	const changed = (data: Data) => (item.kind === 'entries' && data ? new Date((data as Entry).updatedAt).toLocaleString(settings.language, { dateStyle: 'medium', timeStyle: 'short' }) : '');
</script>

<div class="versions" role="table" aria-label={t('What is different')}>
	<div class="row" role="row">
		{#each [[t('This device'), mine], [t('Cloud version'), theirs]] as const as [name, data]}
			<div class="head" role="columnheader"><b>{name}</b>{#if !data}<small>{t('Deleted record')}</small>{:else if changed(data)}<small>{changed(data)}</small>{/if}</div>
		{/each}
	</div>
	{#each only ?? rows as row (row.label)}
		<div class="row" role="row">
			<span class="label" role="rowheader">{row.label}</span>
			{#each [row.mine, row.theirs] as text}<div class="preview" role="cell">{text || '–'}</div>{/each}
		</div>
	{/each}
	{#if photos}
		<div class="row" role="row">
			<span class="label" role="rowheader">{t('Photos')}</span>
			{#each [photos.mine, photos.theirs] as ids}
				<div class="preview" role="cell">
					{#if ids.length}<div class="photos">{#each ids as id (id)}<div><Photo {id} /></div>{/each}</div>{:else}–{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
{#if missing}<p role="status">{t("Some photos can't be shown right now.")}</p>{/if}
{#if mine && theirs}<p>{t(rows.length || photos ? 'Everything else is the same.' : 'Only small details differ, such as the order.')}</p>{/if}

<style>
	.versions { display: grid; gap: 10px; }
	.row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; }
	.label { grid-column: 1 / -1; color: var(--muted); font-size: 0.78rem; }
	.head { font-size: 0.875rem; }
	small { display: block; color: var(--muted); font-size: 0.75rem; }
	.preview { max-height: 200px; overflow: auto; padding: 8px 10px; border-radius: 10px; background: var(--inset); font-size: 0.875rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.photos { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 6px; }
	.photos div { aspect-ratio: 1; border-radius: 8px; background: var(--tile); }
	p { margin: 8px 0 0; color: var(--muted); font-size: 0.78rem; }
</style>
