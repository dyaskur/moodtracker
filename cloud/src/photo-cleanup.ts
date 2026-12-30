import type { Env } from './index';

const WAIT = 7 * 24 * 60 * 60; // a device that was offline still finds a photo another one just removed
const STALLED = 5 * 60; // a cleanup that stopped halfway is taken over after this long

/** An upload is unused until a saved day refers to it. The records triggers clear the mark. False while the photo is being deleted. */
export const markUnused = async (env: Env, user: string, id: string) => !!await env.DB.prepare(`INSERT INTO photo_unused(user_id, id, since) VALUES (?, ?, unixepoch())
	ON CONFLICT(user_id, id) DO UPDATE SET since = excluded.since WHERE deleting = 0 RETURNING id`).bind(user, id).first();

/** Gives back the storage of photos that no day has used for a week. A device that still needs one uploads it again. */
export async function cleanPhotos(env: Env, user: string) {
	const now = Math.floor(Date.now() / 1000);
	const due = [user, now - WAIT, now - STALLED];
	if (!await env.DB.prepare('SELECT 1 FROM photo_unused WHERE user_id = ? AND since < ? AND deleting < ? LIMIT 1').bind(...due).first()) return;
	// Claimed in the database before the file goes. From then on no day can start using the photo and no device can upload it.
	const [, claimed] = await env.DB.batch<{ id: string }>([
		env.DB.prepare(`DELETE FROM photo_unused WHERE user_id = ? AND since < ? AND deleting = 0 AND id IN
			(SELECT p.value FROM records r, json_each(r.data, '$.photos') p WHERE r.user_id = ? AND r.kind = 'entries')`).bind(user, now - WAIT, user),
		env.DB.prepare(`UPDATE photo_unused SET deleting = ? WHERE user_id = ? AND id IN
			(SELECT id FROM photo_unused WHERE user_id = ? AND since < ? AND deleting < ? ORDER BY since LIMIT 500) RETURNING id`).bind(now, user, ...due)
	]);
	const ids = claimed.results.map(({ id }) => id);
	if (!ids.length) return;
	await env.PHOTOS.delete(ids.map((id) => `${user}/${id}`));
	const mine = `SELECT id FROM photo_unused WHERE user_id = ? AND deleting = ? AND id IN (SELECT value FROM json_each(?))`;
	await env.DB.batch(['photo_uploads', 'photo_unused'].map((table) =>
		env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ? AND id IN (${mine})`).bind(user, user, now, JSON.stringify(ids))));
}
