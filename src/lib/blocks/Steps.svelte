<script lang="ts">
	import type { Block } from '#lib/db.ts';
	import { entries, saveEntry } from '#lib/store.svelte.ts';
	let { block, date }: { block: Block; date: string } = $props();

	const steps = $derived(entries.get(date)?.steps);
	let typing = $state<string>(); // the plain digits while the field has the focus; outside it shows 9,536

	function type(text: string) {
		typing = text.replace(/\D/g, '').slice(0, 6);
		const digits = typing;
		saveEntry(date, (e) => {
			if (digits) e.steps = Number(digits); // 0 is an answer, an empty field is not
			else delete e.steps;
		});
	}
</script>

<section class="card">
	<div class="title"><h2>{block.name}</h2></div>
	<label class="field">
		<img src="/icons/footprints.svg" alt="" />
		<input
			type="text" inputmode="numeric" autocomplete="off" aria-label={block.name} placeholder="0"
			value={typing ?? steps?.toLocaleString('en-US') ?? ''}
			onfocus={() => (typing = steps?.toString() ?? '')}
			oninput={(e) => { type(e.currentTarget.value); e.currentTarget.value = typing!; }}
			onblur={() => (typing = undefined)}
		/>
		steps
	</label>
</section>

<style>
	.field { flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 10px; color: var(--muted); font-size: 0.94rem; font-weight: 550; }
	img { width: 34px; padding: 7px; border-radius: 50%; background: var(--tile-on); }
	input { flex: none; width: 7ch; max-width: 100%; color: var(--text); font-size: 1.44rem; font-weight: 700; font-variant-numeric: tabular-nums; text-align: center; }
</style>
