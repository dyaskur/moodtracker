import { access, billingRequest, billingStatus } from './play';
import { cleanPhotos, markUnused } from './photo-cleanup';
import { imageType } from '../../src/lib/image-type';
import { deleteAccount } from './account';
import { auth, fromApp, session, signedOut } from './auth';
import { MAX_RECORD, validCloudData } from '../../src/lib/cloud-contract';

export interface Env {
	DB: D1Database;
	PHOTOS: R2Bucket;
	APP_ORIGIN: string; // the website's address, or a few with spaces between them while it moves
	PLAY_BILLING?: string;
	PLAY_SERVICE_ACCOUNT?: string;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
}

const kinds = ['entries', 'blocks', 'meds', 'goals', 'plan', 'settings'];
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const error = (code: string, status = 400) => Response.json({ error: code }, { status });
const MAX_PHOTO = 5 * 1024 * 1024;

/** Read a bounded body even when Content-Length is missing or false. */
export async function body(request: Request, maximum: number) {
	const reader = request.body?.getReader();
	if (!reader) return new Uint8Array();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const next = await reader.read();
		if (next.done) break;
		size += next.value.byteLength;
		if (size > maximum) {
			await reader.cancel();
			throw new RangeError('body_too_large');
		}
		chunks.push(next.value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
	return bytes;
}

async function route(request: Request, settings: Env): Promise<Response> {
	const url = new URL(request.url);
	if (!settings.APP_ORIGIN.split(' ').includes(url.origin)) return error('wrong_origin', 403);
	const env = { ...settings, APP_ORIGIN: url.origin }; // each address has its own cookies and its own way back from Google
	if (request.method === 'OPTIONS' && fromApp(request)) return new Response(null, { status: 204, headers: {
		'Access-Control-Allow-Methods': 'GET, POST, PUT', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Moodtracker-Account', 'Access-Control-Max-Age': '86400'
	} });
	// No ambient-cookie writes from other sites. The phone app is another origin, but its cookies are never read.
	if (!['GET', 'HEAD'].includes(request.method) && !fromApp(request) && request.headers.get('Origin') !== env.APP_ORIGIN) return error('wrong_origin', 403);
	const login = await auth(request, env, url.pathname);
	if (login) return login;
	const account = await session(request, env);
	// Being signed out is a normal result of session introspection, not a failed request.
	if (!account && url.pathname === '/api/session' && request.method === 'GET') return Response.json({ account: null });
	if (!account) return error('login_required', 401);
	// A session can change in another tab between checking it and sending an operation.
	const expected = request.headers.get('X-Moodtracker-Account');
	if (expected && expected !== account.id) return error('account_mismatch', 403);
	if (url.pathname === '/api/account/delete' && request.method === 'POST') {
		if (!expected) return error('account_required', 400);
		await deleteAccount(env, account.id);
		return signedOut(request, env);
	}
	const paid = env.PLAY_BILLING === 'on';
	if (url.pathname === '/api/session' && request.method === 'GET') {
		return Response.json({ account, ...(paid && { billing: await billingStatus(env, account.id) }) });
	}
	if (paid && url.pathname.startsWith('/api/billing/') && request.method === 'POST') {
		if (!expected) return error('account_required', 400);
		return billingRequest(env, account.id, url.pathname, await body(request, 4096));
	}
	const entitlement = paid ? await access(env, account.id) : undefined;
	if (entitlement?.plan === 'free') return error('payment_required', 402);

	if (url.pathname === '/api/changes' && request.method === 'GET') {
		const cursor = Number(url.searchParams.get('cursor') ?? '0');
		if (!Number.isSafeInteger(cursor) || cursor < 0) return error('invalid_cursor');
		// Send only current revisions. A valid correction also repairs unreadable older history.
		const { results } = await env.DB.prepare(`SELECT c.cursor, c.kind, c.id, c.revision, r.data FROM changes c
			JOIN records r ON r.user_id = c.user_id AND r.kind = c.kind AND r.id = c.id AND r.revision = c.revision
			WHERE c.user_id = ? AND c.cursor > ? ORDER BY c.cursor LIMIT 101`).bind(account.id, cursor).all<{ cursor: number; kind: string; id: string; revision: number; data: string | null }>();
		const page = results.slice(0, 100);
		return Response.json({ changes: page.map((row) => ({ ...row, data: row.data === null ? null : JSON.parse(row.data) })), cursor: page.at(-1)?.cursor ?? cursor, hasMore: results.length > 100 });
	}

	if (url.pathname === '/api/operations' && request.method === 'POST') {
		let op: Record<string, unknown>;
		try {
			const parsed: unknown = JSON.parse(new TextDecoder().decode(await body(request, MAX_RECORD)));
			if (!object(parsed)) return error('invalid_operation');
			op = parsed;
		} catch (e) { if (e instanceof RangeError) throw e; return error('invalid_json'); }
		const { operationId, kind, id, baseRevision, data } = op;
		if (!validId(operationId) || typeof kind !== 'string' || !kinds.includes(kind) || typeof id !== 'string'
			|| !(kind === 'goals' ? /^[a-zA-Z0-9_.-]{1,100}$/.test(id) : validId(id))
			|| !Number.isSafeInteger(baseRevision) || (baseRevision as number) < 0 || (baseRevision as number) >= Number.MAX_SAFE_INTEGER
			|| !(data === null || object(data))) return error('invalid_operation');
		if (kind === 'settings' && (id !== 'preferences' || (data !== null && Object.keys(data).some((key) => !['language', 'theme', 'beans', 'weekStart', 'conditions', 'scales', 'sleepTimes', 'noteFont'].includes(key))))) return error('invalid_settings');
		if (kind === 'plan' && (!['warning', 'grounding', 'contacts', 'care', 'safer'].includes(id) || (data !== null && (data.id !== id || typeof data.value !== 'string')))) return error('invalid_plan');
		if (data !== null && ['blocks', 'meds', 'goals'].includes(kind) && data.id !== id) return error('invalid_record');
		if (!validCloudData(kind, id, data)) return error('invalid_record');
		if (data !== null && kind === 'entries') {
			if (data.date !== id || !Array.isArray(data.photos) || data.photos.length > 3 || !data.photos.every(validId)) return error('invalid_entry');
			// Uploads precede the operation. Never publish dangling photo references.
			for (const photo of data.photos) {
				if (await env.PHOTOS.head(`${account.id}/${photo}`)) continue;
				// A retry still gets its saved result below, also when the photo was removed since.
				if (!await env.DB.prepare('SELECT 1 FROM operations WHERE user_id = ? AND id = ?').bind(account.id, operationId).first()) return error('photo_not_uploaded', 409);
				break;
			}
		}
		// Persist the request and result together. Replaying an ID returns the original outcome,
		// even after subsequent writes; reusing an ID for different input is refused.
		const serialized = JSON.stringify({ kind, id, baseRevision, data });
		// A successful result is fully reconstructible from the identical retry. Keep conflict
		// payloads and legacy operation rows intact, including their original cloud revision.
		const fingerprint = 'sha256:' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))),
			(b) => b.toString(16).padStart(2, '0')).join('');
		const statements = await env.DB.batch([
			// With cleanup, a photo can go between the check above and this. Then nothing is saved.
			paid ? env.DB.prepare(`INSERT INTO operations(user_id, id, request) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM json_each(?) p
				WHERE NOT EXISTS (SELECT 1 FROM photo_uploads WHERE user_id = ? AND id = p.value)
				OR EXISTS (SELECT 1 FROM photo_unused WHERE user_id = ? AND id = p.value AND deleting > 0)) ON CONFLICT DO NOTHING`)
				.bind(account.id, operationId, serialized, JSON.stringify(kind === 'entries' && data !== null ? data.photos : []), account.id, account.id)
				: env.DB.prepare('INSERT INTO operations(user_id, id, request) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(account.id, operationId, serialized),
			env.DB.prepare(`INSERT INTO records(user_id, kind, id, revision, data, operation_id)
				SELECT ?, ?, ?, 1, ?, ? WHERE ? = 0
				AND EXISTS (SELECT 1 FROM operations WHERE user_id = ? AND id = ? AND result IS NULL AND request = ?)
				ON CONFLICT(user_id, kind, id) DO NOTHING`).bind(account.id, kind, id, data === null ? null : JSON.stringify(data), operationId, baseRevision, account.id, operationId, serialized),
			env.DB.prepare(`UPDATE records SET revision = revision + 1, data = ?, operation_id = ?
				WHERE user_id = ? AND kind = ? AND id = ? AND revision = ?
				AND EXISTS (SELECT 1 FROM operations WHERE user_id = ? AND id = ? AND result IS NULL AND request = ?)`)
				.bind(data === null ? null : JSON.stringify(data), operationId, account.id, kind, id, baseRevision, account.id, operationId, serialized),
			env.DB.prepare(`UPDATE operations SET result = json_object(
				'status', CASE WHEN EXISTS (SELECT 1 FROM records WHERE user_id = ? AND kind = ? AND id = ? AND operation_id = ?) THEN 'applied' ELSE 'conflict' END,
				'record', json_object('kind', ?, 'id', ?,
					'revision', COALESCE((SELECT revision FROM records WHERE user_id = ? AND kind = ? AND id = ?), 0),
					'data', json((SELECT data FROM records WHERE user_id = ? AND kind = ? AND id = ?))))
				WHERE user_id = ? AND id = ? AND result IS NULL AND request = ?`)
				.bind(account.id, kind, id, operationId, kind, id, account.id, kind, id, account.id, kind, id, account.id, operationId, serialized),
			env.DB.prepare('SELECT request, result FROM operations WHERE user_id = ? AND id = ?').bind(account.id, operationId),
			...(paid ? [env.DB.prepare(`UPDATE operations SET request=?,result='{"status":"applied"}'
				WHERE user_id=? AND id=? AND request=? AND json_extract(result,'$.status')='applied'`)
				.bind(fingerprint, account.id, operationId, serialized)] : [])
		]);
		const saved = statements[4].results[0] as { request: string; result: string } | undefined;
		if (!saved) return error('photo_not_uploaded', 409);
		if (saved.request.startsWith('sha256:')) {
			if (saved.request !== fingerprint) return error('operation_id_reused', 409);
			return Response.json({ status: 'applied', record: { kind, id, revision: (baseRevision as number) + 1, data } });
		}
		if (saved.request !== serialized) return error('operation_id_reused', 409);
		const result = JSON.parse(saved.result);
		return Response.json(result, { status: result.status === 'conflict' ? 409 : 200 });
	}

	const photo = /^\/api\/photos\/([a-zA-Z0-9_-]{1,100})$/.exec(url.pathname);
	if (photo) {
		const key = `${account.id}/${photo[1]}`;
		if (request.method === 'GET') {
			const file = await env.PHOTOS.get(key);
			return file ? new Response(file.body, { headers: { 'Content-Type': file.httpMetadata?.contentType ?? 'image/jpeg', ETag: file.httpEtag } }) : error('not_found', 404);
		}
		if (request.method === 'PUT') {
			const bytes = await body(request, MAX_PHOTO);
			const contentType = imageType(bytes);
			if (!contentType || request.headers.get('Content-Type') !== contentType) return error('invalid_image', 415);
			// One atomic reservation bounds published and orphaned uploads, including concurrent requests.
			// Pre-release limits: 100 MiB/1,000 photos per account, 1 GiB/10,000 for the deployment.
			if (entitlement) {
				await cleanPhotos(env, account.id).catch(() => {}); // the next one finishes it
				if (!await markUnused(env, account.id, photo[1])) return error('temporarily_unavailable', 503);
				await env.DB.prepare(`INSERT INTO photo_uploads(user_id,id,bytes)
					SELECT ?,?,? WHERE (SELECT COALESCE(SUM(bytes),0) FROM photo_uploads WHERE user_id=?) + ? <= ?
					AND (SELECT COUNT(*) FROM photo_uploads WHERE user_id=?) < 50000
					ON CONFLICT(user_id,id) DO NOTHING`)
					.bind(account.id, photo[1], bytes.byteLength, account.id, bytes.byteLength, entitlement.limit, account.id).run();
			} else await env.DB.prepare(`INSERT INTO photo_uploads (user_id, id, bytes)
				SELECT ?, ?, ? WHERE
				(SELECT COALESCE(SUM(bytes), 0) FROM photo_uploads WHERE user_id = ?) + ? <= 104857600
				AND (SELECT COUNT(*) FROM photo_uploads WHERE user_id = ?) < 1000
				AND (SELECT COALESCE(SUM(bytes), 0) FROM photo_uploads) + ? <= 1073741824
				AND (SELECT COUNT(*) FROM photo_uploads) < 10000
				ON CONFLICT (user_id, id) DO NOTHING`).bind(account.id, photo[1], bytes.byteLength, account.id, bytes.byteLength, account.id, bytes.byteLength).run();
			const reservation = await env.DB.prepare('SELECT bytes FROM photo_uploads WHERE user_id = ? AND id = ?').bind(account.id, photo[1]).first<{ bytes: number }>();
			if (!reservation) return error('photo_storage_limit', 413);
			if (reservation.bytes !== bytes.byteLength) return error('photo_id_reused', 409);
			// Immutable object IDs: a retry may resend the same bytes, never replace another version.
			const checksum = await crypto.subtle.digest('SHA-256', bytes);
			const file = await env.PHOTOS.put(key, bytes, { sha256: checksum, onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType } });
			if (!file) {
				const previous = await env.PHOTOS.head(key);
				const existing = previous?.checksums.sha256;
				if (!existing || !new Uint8Array(checksum).every((x, i) => x === new Uint8Array(existing)[i])) return error('photo_id_reused', 409);
			}
			// The account can be deleted while its photo is on the way. Then nothing refers to the file, so it may not stay.
			if (!await env.DB.prepare('SELECT 1 FROM photo_uploads WHERE user_id = ? AND id = ?').bind(account.id, photo[1]).first()) {
				await env.PHOTOS.delete(key);
				return error('login_required', 401);
			}
			return new Response(null, { status: 204 });
		}
	}
	return error('not_found', 404);
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		let response: Response;
		try { response = await route(request, env); }
		catch (e) { response = error(e instanceof RangeError ? 'body_too_large' : 'temporarily_unavailable', e instanceof RangeError ? 413 : 503); }
		if (fromApp(request)) response.headers.set('Access-Control-Allow-Origin', request.headers.get('Origin')!);
		response.headers.append('Vary', 'Origin');
		response.headers.set('Cache-Control', 'no-store');
		response.headers.set('X-Content-Type-Options', 'nosniff');
		response.headers.set('Referrer-Policy', 'no-referrer');
		return response;
	}
};
