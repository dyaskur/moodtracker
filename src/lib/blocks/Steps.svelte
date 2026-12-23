<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	import { number, t } from '#lib/text.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const steps = $derived(entries.get(date)?.steps);
	let typing = $state<string>(); // what is typed while the field has the focus; outside it shows 9,536
	let before: number | undefined; // the steps when the field got the focus

	/** 9,536 and 9.536 are the same number. Undefined for one that can't be right, such as 12.5. */
	const digitsOf = (text: string) => /^\d{0,6}$/.exec(text.trim().replace(/^(\d{1,3})[.,\s](?=\d{3}$)/, '$1'))?.[0];
	const save = (steps?: number) => saveEntry(date, (e) => {
		if (steps === undefined) delete e.steps;
		else e.steps = steps;
	});

	/** Saves at every key, because the app can be closed at any moment. */
	function type(text: string) {
		typing = text;
		const digits = digitsOf(text);
		if (digits !== undefined) save(digits ? Number(digits) : undefined); // 0 is an answer, an empty field is not
	}
	/** Leaving a number that can't be right brings the one from before back, or 1234567 would stay as the 123456 it was on the way. */
	function leave() {
		if (typing !== undefined && digitsOf(typing) === undefined) save(before);
		typing = undefined;
	}
</script>

<section class="card">
	<div class="title"><h2>{block.name}</h2></div>
	<label class="field">
		<img src="/icons/footprints.svg" alt="" />
		<input
			type="text" inputmode="numeric" autocomplete="off" aria-label={block.name} placeholder="0"
			value={typing ?? (steps === undefined ? '' : number(steps))}
			onfocus={() => { before = steps; typing = steps?.toString() ?? ''; }}
			oninput={(e) => type(e.currentTarget.value)}
			onblur={leave}
		/>
		{t('steps')}
	</label>
</section>

<style>
	.field { flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 10px; color: var(--muted); font-size: 0.94rem; font-weight: 550; }
	img { width: 34px; padding: 7px; border-radius: 50%; background: var(--tile-on); }
	input { flex: none; width: 7ch; max-width: 100%; color: var(--text); font-size: 1.44rem; font-weight: 700; font-variant-numeric: tabular-nums; text-align: center; }
</style>
