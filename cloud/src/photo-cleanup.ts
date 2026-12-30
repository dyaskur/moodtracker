import type { Env } from './index';

const WAIT = 7 * 24 * 60 * 60; // a device that was offline still finds a photo another one just removed

/** An upload is unused until a saved day refers to it. The records triggers clear the mark. */
export const markUnused = (env: Env, user: string, id: string) => env.DB.prepare(`INSERT INTO photo_unused(user_id, id, since) VALUES (?, ?, unixepoch())
	ON CONFLICT(user_id, id) DO UPDATE SET since = excluded.since`).bind(user, id).run();

/** Gives back the storage of photos that no day has used for a week. A device that still needs one uploads it again. */
export async function cleanPhotos(env: Env, user: string) {
	const before = Math.floor(Date.now() / 1000) - WAIT;
	const { results: old } = await env.DB.prepare('SELECT id FROM photo_unused WHERE user_id = ? AND since < ? ORDER BY since LIMIT 20').bind(user, before).all<{ id: string }>();
	if (!old.length) return;
	const { results: days } = await env.DB.prepare(`SELECT DISTINCT p.value AS id FROM records r, json_each(r.data, '$.photos') p
		WHERE r.user_id = ? AND r.kind = 'entries'`).bind(user).all<{ id: string }>();
	const used = new Set(days.map(({ id }) => id));
	const gone = old.filter(({ id }) => !used.has(id));
	// The files go first: if this stops halfway, the space stays counted and the next time finishes it.
	if (gone.length) await env.PHOTOS.delete(gone.map(({ id }) => `${user}/${id}`));
	await env.DB.batch([
		...gone.map(({ id }) => env.DB.prepare(`DELETE FROM photo_uploads WHERE user_id = ? AND id = ?
			AND EXISTS (SELECT 1 FROM photo_unused WHERE user_id = ? AND id = ? AND since < ?)`).bind(user, id, user, id, before)),
		...old.map(({ id }) => env.DB.prepare('DELETE FROM photo_unused WHERE user_id = ? AND id = ? AND since < ?').bind(user, id, before))
	]);
}
