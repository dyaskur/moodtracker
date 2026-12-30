import { db, newId } from './db.ts';
import { blank, changeEverything, deletedAt, entries, saveEntry, store } from './store.svelte.ts';
import { deleteUnusedPhotos, trackedWrite } from './sync-db.ts';
import type { Text } from './text.ts';

export const MAX_PHOTOS = 3; // a day
export const FULL: Text = 'A day holds up to three photos.';
const CHANGED: Text = 'The journal is changing or needs reloading. Wait for it to finish or reload, then choose the photo again.';
let adding = Promise.resolve<Text | undefined>(undefined);

/** Makes a photo small enough to keep on the device: longest side 1600 px, aiming for 200 KB. Fails if the browser can't open it. */
export async function shrink(file: Blob) {
	const image = await createImageBitmap(file);
	try {
		const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
		const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
		canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
		for (const quality of [0.82, 0.7, 0.55]) {
			const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
			if (blob.type !== 'image/webp') break;
			if (blob.size <= 200_000 || quality === 0.55) return blob.arrayBuffer();
		}
		return (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 })).arrayBuffer();
	} finally { image.close(); }
}

/** Adds a photo to the day, unless the day was deleted after it was picked. If that doesn't work, returns what to tell the person. */
export function addPhoto(date: string, jpeg: ArrayBuffer, picked: number): Promise<Text | undefined> {
	adding = adding.catch(() => undefined).then(async () => {
		if (store.restoring || store.reloadRequired) return CHANGED;
		if ((deletedAt.get(date) ?? 0) > picked) return;
		if (entries.get(date)?.photos.length === MAX_PHOTOS) return FULL; // others can be added while this one is made smaller
		const id = newId();
		let message: Text | undefined;
		try {
			await changeEverything(() => trackedWrite('entries', date, async () => {
				// This check shares the entry transaction with cloud tombstones, including deletion followed by recreation.
				if (Number((await db.meta.get(`deleted-${date}`))?.value ?? 0) > performance.timeOrigin + picked) return;
				if (Number((await db.meta.get('photos-reset'))?.value ?? 0) > performance.timeOrigin + picked) { message = CHANGED; return; }
				const day = await db.entries.get(date) ?? blank(date);
				if (day.photos.length >= MAX_PHOTOS) { message = FULL; return; }
				await db.entries.put({ ...day, photos: [...day.photos, id], updatedAt: Date.now() });
				await db.photos.put({ id, jpeg });
			}), false);
			return message;
		} catch (error) { console.error(error); }
		return "That picture couldn't be saved. Free some space on this device, then try again.";
	});
	return adding;
}

export const removePhoto = (date: string, id: string) =>
	saveEntry(date, (e) => { e.photos = e.photos.filter((photo) => photo !== id); }, { id, save: () => deleteUnusedPhotos([id]) });
