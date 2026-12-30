import type { Env } from './index';

async function deletePhotos(env: Env, user: string) {
	for (;;) {
		const { objects } = await env.PHOTOS.list({ prefix: `${user}/` }); // up to 1,000, as many as one delete takes
		if (!objects.length) return;
		await env.PHOTOS.delete(objects.map(({ key }) => key));
	}
}

/** Deletes everything the server has about one person. Safe to repeat: the account goes last, so a failure halfway leaves a login to try again with. */
export async function deleteAccount(env: Env, user: string) {
	await deletePhotos(env, user);
	// The tables of paid sync are missing until their migration has run.
	const { results } = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'
		AND name IN ('photo_unused', 'play_purchases', 'launch_slots', 'cloud_grants', 'verify_attempts')`).all<{ name: string }>();
	const tables = [...results.map(({ name }) => name), 'photo_uploads', 'changes', 'records', 'operations', 'sessions'];
	await env.DB.batch([
		...tables.map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(user)),
		env.DB.prepare("DELETE FROM oauth_attempts WHERE verifier LIKE '% ' || ?").bind(user), // an app login that is not finished
		env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user)
	]);
	// Another device may have been uploading. From here on it can't: its login is gone, and an upload on the way removes itself.
	// The account is deleted by now, so this can't fail the request: nobody could sign in to repeat it.
	await deletePhotos(env, user).catch(() => deletePhotos(env, user)).catch((e) => console.error('photos left after account deletion', e));
}
