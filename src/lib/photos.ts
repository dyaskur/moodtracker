import { db, newId } from './db.ts';
import { deletedAt, entries, saveEntry } from './store.svelte.ts';
import type { Text } from './text.ts';

export const MAX_PHOTOS = 3; // a day
export const FULL: Text = 'A day holds up to three photos.';

/** Makes a photo small enough to keep on the device: longest side 1600 px, JPEG. Fails if the browser can't open it. */
export async function shrink(file: Blob) {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
	const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
	canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close(); // about 50 MB for a photo from a phone
	return (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })).arrayBuffer();
}

/** Adds a photo to the day, unless the day was deleted after it was picked. If that doesn't work, returns what to tell the person. */
export async function addPhoto(date: string, jpeg: ArrayBuffer, picked: number): Promise<Text | undefined> {
	if ((deletedAt.get(date) ?? 0) > picked) return;
	if (entries.get(date)?.photos.length === MAX_PHOTOS) return FULL; // others can be added while this one is made smaller
	const id = newId();
	if (await saveEntry(date, (e) => { e.photos.push(id); }, { id, save: () => db.photos.put({ id, jpeg }) })) return;
	await removePhoto(date, id); // a photo is what fills up a device, so ask instead of trying again later
	return "That picture couldn't be saved. Free some space on this device, then try again.";
}

export const removePhoto = (date: string, id: string) =>
	saveEntry(date, (e) => { e.photos = e.photos.filter((photo) => photo !== id); }, { id, save: () => db.photos.delete(id) });
