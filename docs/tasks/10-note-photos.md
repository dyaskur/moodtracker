# 10 Note and photos

After this task a day can hold a note and up to three photos, and both work offline.

![Note and photos on the entry page](../ref/mock-entry.png)

## Files

`src/lib/photos.ts`

```ts
import { db, newId } from './db.ts';
import { saveEntry, write } from './store.svelte.ts';

/** Makes a photo small enough to keep on the device: longest side 1600 px, JPEG. */
async function shrink(file: Blob) {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
	const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
	canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close(); // about 50 MB for a photo from a phone
	return (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })).arrayBuffer();
}

/** Adds a photo to the day. If that doesn't work, returns what to tell the person. */
export async function addPhoto(date: string, file: Blob) {
	const jpeg = await shrink(file).catch(() => undefined);
	if (!jpeg) return "That picture can't be opened.";
	const id = newId();
	try {
		await db.photos.put({ id, jpeg }); // not through write(), which would try again later without the day knowing its photo
	} catch (error) {
		console.error(error);
		return "That picture couldn't be saved. Free some space on this device, then try again.";
	}
	await saveEntry(date, (e) => { e.photos.push(id); });
}

export async function removePhoto(date: string, id: string) {
	await saveEntry(date, (e) => { e.photos = e.photos.filter((photo) => photo !== id); });
	await write(id, () => db.photos.delete(id));
}
```

In the test, a 4000 × 3000 photo of 750 KB became 1600 × 1200 and 166 KB, and a sideways photo was turned upright. When `addPhoto` returns a message, show it below the squares.

`src/lib/Photo.svelte`

```svelte
<script lang="ts">
	import { db } from '#lib/db.ts';
	/** Fills its parent. Set --fit to 'contain' to show the whole picture. */
	let { id, alt = 'Photo' }: { id: string; alt?: string } = $props();
	let src = $state('');

	$effect(() => {
		let url = '';
		let gone = false;
		db.photos.get(id).then((photo) => {
			if (photo && !gone) src = url = URL.createObjectURL(new Blob([photo.jpeg], { type: 'image/jpeg' }));
		});
		return () => {
			gone = true;
			URL.revokeObjectURL(url);
		};
	});
</script>

{#if src}<img {src} {alt} />{/if}

<style>
	img { display: block; width: 100%; height: 100%; object-fit: var(--fit, cover); border-radius: inherit; }
</style>
```

## Build

1. `src/lib/blocks/Note.svelte` is one text area that saves on every `input` event. Give it `field-sizing: content` so it grows with the text, and a minimum of three lines for browsers without it. The placeholder is "Anything you want to remember?"
2. `src/lib/blocks/Photos.svelte` shows three squares. "+" opens `<input type="file" accept="image/*" multiple>`, which offers the camera and the photo library on phones. Take only as many files as there are free squares.
3. A tap on a photo opens it full screen in a `<dialog>`. The × on a square asks first, then removes it: a photo taken inside the app has no other copy.
4. Show the first photo on the day card, full width and 130 px high.

## Done when

- [x] Text typed right before the app is closed is there on the next start.
- [x] A photo added offline is still there after a reload offline.
- [x] Removing a photo, or deleting the day, also removes it from the `photos` table (DevTools, Application, IndexedDB).
- [x] Picking five photos on an empty day keeps three.
- [ ] A portrait photo from a real phone stands upright.
