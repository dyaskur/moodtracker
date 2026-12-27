import * as oidc from 'openid-client';
import type { Env } from './index';

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
async function hash(value: string) {
	return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), (x) => x.toString(16).padStart(2, '0')).join('');
}

function cookieName(env: Env, name: string) {
	return `${env.APP_ORIGIN.startsWith('https:') ? '__Host-' : ''}moodtracker_${name}`;
}
function readCookie(request: Request, env: Env, name: string) {
	return request.headers.get('Cookie')?.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${cookieName(env, name)}=`))?.split('=')[1];
}
function cookie(env: Env, name: string, value: string, seconds: number) {
	return `${cookieName(env, name)}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${env.APP_ORIGIN.startsWith('https:') ? '; Secure' : ''}`;
}

export async function session(request: Request, env: Env) {
	const token = readCookie(request, env, 'session');
	if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
	return env.DB.prepare(`SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
		WHERE token_hash = ? AND expires_at > ?`).bind(await hash(token), now()).first<{ id: string; email: string }>();
}

export async function auth(request: Request, env: Env, path: string): Promise<Response | undefined> {
	if (path === '/api/auth/logout' && request.method === 'POST') {
		const token = readCookie(request, env, 'session');
		if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(token)).run();
		return new Response(null, { status: 204, headers: { 'Set-Cookie': cookie(env, 'session', '', 0) } });
	}
	if (request.method !== 'GET' || !['/api/auth/google', '/api/auth/callback'].includes(path)) return;
	if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return Response.json({ error: 'login_not_configured' }, { status: 503 });
	const google = new oidc.Configuration({
		issuer: 'https://accounts.google.com',
		authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
		token_endpoint: 'https://oauth2.googleapis.com/token',
		userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
		jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
		id_token_signing_alg_values_supported: ['RS256']
	}, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
	if (path === '/api/auth/google') {
		// Prevent another site from silently initiating login in the background.
		if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return Response.json({ error: 'wrong_origin' }, { status: 403 });
		const state = oidc.randomState();
		const verifier = oidc.randomPKCECodeVerifier();
		await env.DB.batch([
			env.DB.prepare('DELETE FROM oauth_attempts WHERE expires_at <= ?').bind(now()),
			env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now()),
			env.DB.prepare('INSERT INTO oauth_attempts VALUES (?, ?, ?)').bind(await hash(state), verifier, now() + 600)
		]);
		return new Response(null, { status: 302, headers: {
			Location: oidc.buildAuthorizationUrl(google, {
				redirect_uri: `${env.APP_ORIGIN}/api/auth/callback`, scope: 'openid email', state,
				code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256'
			}).toString(),
			'Set-Cookie': cookie(env, `oauth_${state}`, state, 600)
		} });
	}

	const url = new URL(request.url);
	const state = url.searchParams.get('state');
	const code = url.searchParams.get('code');
	const failed = (clearCookie = true) => new Response(null, { status: 302, headers: {
		Location: `${env.APP_ORIGIN}/settings?sync=login_failed`,
		...(clearCookie ? { 'Set-Cookie': cookie(env, `oauth_${state}`, '', 0) } : {})
	} });
	if (!state || !/^[A-Za-z0-9_-]{1,200}$/.test(state) || state !== readCookie(request, env, `oauth_${state}`)) return failed(false);
	// Consume state once, even when exchanging the code fails. A retry starts a fresh login.
	const attempt = await env.DB.prepare('DELETE FROM oauth_attempts WHERE state_hash = ? AND expires_at > ? RETURNING verifier').bind(await hash(state), now()).first<{ verifier: string }>();
	if (!attempt || !code || code.length > 4096) return failed();
	try {
		const tokens = await oidc.authorizationCodeGrant(google, url, { pkceCodeVerifier: attempt.verifier, expectedState: state, idTokenExpected: true });
		const user = await oidc.fetchUserInfo(google, tokens.access_token, tokens.claims()!.sub);
		if (typeof user.sub !== 'string' || !user.sub || typeof user.email !== 'string' || user.email_verified !== true) return failed();
		const account = await env.DB.prepare(`INSERT INTO users VALUES (?, ?, ?)
			ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email RETURNING id`).bind(crypto.randomUUID(), user.sub, user.email).first<{ id: string }>();
		const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, '0')).join('');
		const previous = readCookie(request, env, 'session');
		await env.DB.batch([
			env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(previous ?? '')),
			env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await hash(token), account!.id, now() + SESSION_SECONDS)
		]);
		const headers = new Headers({ Location: `${env.APP_ORIGIN}/settings?sync=connected` });
		headers.append('Set-Cookie', cookie(env, 'session', token, SESSION_SECONDS));
		// A callback can finish after a newer login starts; clear only its own cookie.
		headers.append('Set-Cookie', cookie(env, `oauth_${state}`, '', 0));
		return new Response(null, { status: 302, headers });
	} catch {
		return failed();
	}
}
