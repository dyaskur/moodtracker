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
