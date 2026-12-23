# 10 Note and photos

After this task a day can hold a note and up to three photos, and both work offline.

![Note and photos on the entry page](../ref/mock-entry.png)

## Files

`src/lib/photos.ts`

```ts
import { db } from './db.ts';
import { saveEntry, write } from './store.svelte.ts';

/** Makes a photo small enough to keep on the device: longest side 1600 px, JPEG. */
async function shrink(file: Blob) {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
	const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
	canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
	return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
}

/** Returns false if the file isn't a picture this device can open. */
export async function addPhoto(date: string, file: Blob) {
	const blob = await shrink(file).catch(() => undefined);
	if (!blob) return false;
	const id = crypto.randomUUID();
	if (await write(id, () => db.photos.put({ id, blob }))) await saveEntry(date, (e) => { e.photos.push(id); });
	return true;
}

export async function removePhoto(date: string, id: string) {
	await saveEntry(date, (e) => { e.photos = e.photos.filter((photo) => photo !== id); });
	await write(id, () => db.photos.delete(id));
}
```

In the test, a 4000 × 3000 photo of 750 KB became 1600 × 1200 and 166 KB, and a sideways photo was turned upright. When `addPhoto` returns false, show "That picture can't be opened." below the squares. A full device raises the "not saved" banner.

`src/lib/Photo.svelte`

```svelte
<script lang="ts">
	import { db } from '#lib/db.ts';
	let { id, alt = 'Photo' }: { id: string; alt?: string } = $props();
	let src = $state('');

	$effect(() => {
		let url = '';
		let gone = false;
		db.photos.get(id).then((photo) => {
			if (photo && !gone) src = url = URL.createObjectURL(photo.blob);
		});
		return () => {
			gone = true;
			URL.revokeObjectURL(url);
		};
	});
</script>

{#if src}<img {src} {alt} />{/if}

<style>
	img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
</style>
```

## Build

1. `src/lib/blocks/Note.svelte` is one text area that saves on every `input` event. Give it `field-sizing: content` so it grows with the text, and a minimum of three lines for browsers without it. The placeholder is "Anything you want to remember?"
2. `src/lib/blocks/Photos.svelte` shows three squares. "+" opens `<input type="file" accept="image/*" multiple>`, which offers the camera and the photo library on phones. Take only as many files as there are free squares.
3. A tap on a photo opens it full screen in a `<dialog>`. The × on a square removes it.
4. Show the first photo on the day card, full width and 130 px high.

## Done when

- [ ] Text typed right before the app is closed is there on the next start.
- [ ] A photo added offline is still there after a reload offline.
- [ ] Removing a photo, or deleting the day, also removes it from the `photos` table (DevTools, Application, IndexedDB).
- [ ] Picking five photos on an empty day keeps three.
- [ ] A portrait photo from a real phone stands upright.
