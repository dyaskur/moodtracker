import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as oidc from 'openid-client';
import { body, type Env } from './index';

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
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

/** The phone app's web view has its own origin. It gets no cookies: it sends its session as a bearer token. */
export const fromApp = (request: Request) => ['https://localhost', 'capacitor://localhost'].includes(request.headers.get('Origin') ?? '');
const sessionToken = (request: Request, env: Env) => fromApp(request)
	? /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') ?? '')?.[1]
	: readCookie(request, env, 'session');
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, '0')).join('');
const HEX = /^[a-f0-9]{64}$/;

/** Ends an app login in the phone's browser. The button is for browsers that only open apps after a tap. */
function backToApp(request: Request, result: string, headers: HeadersInit) {
	const link = `lc.gj.moodtracker://auth?${result}`; // callers only pass fixed text and hex
	const indonesian = /^(id|in)\b/i.test(request.headers.get('Accept-Language') ?? '');
	const response = new Response(`<!doctype html><html lang="${indonesian ? 'id' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="0;url=${link}"><title>MoodTracker</title>
<body style="font:1.1rem system-ui;text-align:center;padding:30vh 24px 0"><a href="${link}" style="display:inline-block;padding:16px 28px;border-radius:16px;background:#3d5a45;color:#fff;text-decoration:none">${indonesian ? 'Kembali ke MoodTracker' : 'Return to MoodTracker'}</a></body></html>`, { headers });
	response.headers.set('Content-Type', 'text/html; charset=utf-8');
	response.headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
	return response;
}

/** One account per Google user, however they sign in. */
async function accountOf(env: Env, sub: string, email: string) {
	const account = await env.DB.prepare(`INSERT INTO users VALUES (?, ?, ?)
		ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email RETURNING id`).bind(crypto.randomUUID(), sub, email).first<{ id: string }>();
	return account!.id;
}
async function appSession(env: Env, userId: string) {
	const token = randomToken();
	await env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await hash(token), userId, now() + SESSION_SECONDS).run();
	return Response.json({ token });
}
const clean = (env: Env) => [
	env.DB.prepare('DELETE FROM oauth_attempts WHERE expires_at <= ?').bind(now()),
	env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now())
];

const googleKeys = createRemoteJWKSet(new URL(KEYS));

/** Android's own account picker. The app asks for a nonce, Google signs it together with who the person is, and it works once. */
async function native(request: Request, env: Env, path: string) {
	if (!fromApp(request)) return Response.json({ error: 'wrong_origin' }, { status: 403 });
	if (!env.GOOGLE_CLIENT_ID) return Response.json({ error: 'login_not_configured' }, { status: 503 });
	if (path === '/api/auth/native/start') {
		const nonce = randomToken();
		await env.DB.batch([...clean(env), env.DB.prepare('INSERT INTO oauth_attempts VALUES (?, ?, ?)').bind(await hash(`native:${nonce}`), 'native', now() + 600)]);
		return Response.json({ nonce, clientId: env.GOOGLE_CLIENT_ID }); // the ID is public, and this way the app never has an old one
	}
	const refused = () => Response.json({ error: 'login_failed' }, { status: 400 });
	let idToken: unknown;
	try { idToken = JSON.parse(new TextDecoder().decode(await body(request, 8192)))?.idToken; }
	catch (e) { if (e instanceof RangeError) throw e; return Response.json({ error: 'invalid_json' }, { status: 400 }); }
	if (typeof idToken !== 'string') return refused();
	let claims;
	try {
		claims = (await jwtVerify(idToken, googleKeys, {
			issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: env.GOOGLE_CLIENT_ID, algorithms: ['RS256'], requiredClaims: ['exp', 'sub']
		})).payload;
	} catch { return refused(); }
	const { sub, email, email_verified: verified, nonce } = claims;
	if (!sub || typeof email !== 'string' || verified !== true || typeof nonce !== 'string') return refused();
	const attempt = await env.DB.prepare('DELETE FROM oauth_attempts WHERE state_hash = ? AND expires_at > ? RETURNING verifier').bind(await hash(`native:${nonce}`), now()).first();
	return attempt ? appSession(env, await accountOf(env, sub, email)) : refused();
}

/** Trades the code from backToApp for a session. Only the app that started the login knows the verifier. */
async function exchange(request: Request, env: Env) {
	let input: { code?: unknown; verifier?: unknown } | null;
	try { input = JSON.parse(new TextDecoder().decode(await body(request, 1024))); }
	catch (e) { if (e instanceof RangeError) throw e; return Response.json({ error: 'invalid_json' }, { status: 400 }); }
	const { code, verifier } = input ?? {};
	const refused = () => Response.json({ error: 'login_failed' }, { status: 400 });
	if (typeof code !== 'string' || !HEX.test(code) || typeof verifier !== 'string' || !HEX.test(verifier)) return refused();
	// Consumed even when the verifier is wrong, so a stolen code can't be tried twice.
	const grant = await env.DB.prepare('DELETE FROM oauth_attempts WHERE state_hash = ? AND expires_at > ? RETURNING verifier').bind(await hash(`app-code:${code}`), now()).first<{ verifier: string }>();
	const [challenge, userId] = grant?.verifier.split(' ') ?? [];
	if (!userId || challenge !== await hash(verifier)) return refused();
	return appSession(env, userId);
}

/** The website's cookie goes too. The app forgets its own token. */
export const signedOut = (request: Request, env: Env) => new Response(null, { status: 204, headers: fromApp(request) ? {} : { 'Set-Cookie': cookie(env, 'session', '', 0) } });

export async function session(request: Request, env: Env) {
	const token = sessionToken(request, env);
	if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
	return env.DB.prepare(`SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
		WHERE token_hash = ? AND expires_at > ?`).bind(await hash(token), now()).first<{ id: string; email: string }>();
}

export async function auth(request: Request, env: Env, path: string): Promise<Response | undefined> {
	if (path === '/api/auth/logout' && request.method === 'POST') {
		const token = sessionToken(request, env);
		if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(token)).run();
		return signedOut(request, env);
	}
	if (path === '/api/auth/app' && request.method === 'POST') return exchange(request, env);
	if (['/api/auth/native/start', '/api/auth/native'].includes(path) && request.method === 'POST') return native(request, env, path);
	if (request.method !== 'GET' || !['/api/auth/google', '/api/auth/callback'].includes(path)) return;
	if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return Response.json({ error: 'login_not_configured' }, { status: 503 });
	const google = new oidc.Configuration({
		issuer: 'https://accounts.google.com',
		authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
		token_endpoint: 'https://oauth2.googleapis.com/token',
		userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
		jwks_uri: KEYS,
		id_token_signing_alg_values_supported: ['RS256']
	}, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
	if (path === '/api/auth/google') {
		const app = new URL(request.url).searchParams.get('app');
		if (app !== null && !HEX.test(app)) return Response.json({ error: 'invalid_request' }, { status: 400 });
		// Prevent another site from silently initiating login in the background.
		// Browsers may also call a page opened by an app cross-site. An app login asks which account to use and sets no session here.
		if (!app && request.headers.get('Sec-Fetch-Site') === 'cross-site') return Response.json({ error: 'wrong_origin' }, { status: 403 });
		const state = oidc.randomState();
		const verifier = oidc.randomPKCECodeVerifier();
		await env.DB.batch([
			...clean(env),
			env.DB.prepare('INSERT INTO oauth_attempts VALUES (?, ?, ?)').bind(await hash(state), app ? `${verifier} ${app}` : verifier, now() + 600)
		]);
		return new Response(null, { status: 302, headers: {
			Location: oidc.buildAuthorizationUrl(google, {
				redirect_uri: `${env.APP_ORIGIN}/api/auth/callback`, scope: 'openid email', state,
				code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
				...(app ? { prompt: 'select_account' } : {})
			}).toString(),
			'Set-Cookie': cookie(env, `oauth_${state}`, state, 600)
		} });
	}

	const url = new URL(request.url);
	const state = url.searchParams.get('state');
	const code = url.searchParams.get('code');
	let app: string | undefined;
	const failed = (clearCookie = true) => app ? backToApp(request, 'error=login_failed', { 'Set-Cookie': cookie(env, `oauth_${state}`, '', 0) }) : new Response(null, { status: 302, headers: {
		Location: `${env.APP_ORIGIN}/settings?sync=login_failed`,
		...(clearCookie ? { 'Set-Cookie': cookie(env, `oauth_${state}`, '', 0) } : {})
	} });
	if (!state || !/^[A-Za-z0-9_-]{1,200}$/.test(state) || state !== readCookie(request, env, `oauth_${state}`)) return failed(false);
	// Consume state once, even when exchanging the code fails. A retry starts a fresh login.
	const attempt = await env.DB.prepare('DELETE FROM oauth_attempts WHERE state_hash = ? AND expires_at > ? RETURNING verifier').bind(await hash(state), now()).first<{ verifier: string }>();
	// An app login keeps the app's challenge after the PKCE verifier, which has no spaces.
	const [verifier, challenge] = attempt?.verifier.split(' ') ?? [];
	app = challenge;
	if (!attempt || !code || code.length > 4096) return failed();
	try {
		const tokens = await oidc.authorizationCodeGrant(google, url, { pkceCodeVerifier: verifier, expectedState: state, idTokenExpected: true });
		const user = await oidc.fetchUserInfo(google, tokens.access_token, tokens.claims()!.sub);
		if (typeof user.sub !== 'string' || !user.sub || typeof user.email !== 'string' || user.email_verified !== true) return failed();
		const account = await accountOf(env, user.sub, user.email);
		if (app) {
			const appCode = randomToken();
			await env.DB.prepare('INSERT INTO oauth_attempts VALUES (?, ?, ?)').bind(await hash(`app-code:${appCode}`), `${app} ${account}`, now() + 120).run();
			return backToApp(request, `code=${appCode}`, { 'Set-Cookie': cookie(env, `oauth_${state}`, '', 0) });
		}
		const token = randomToken();
		const previous = readCookie(request, env, 'session');
		await env.DB.batch([
			env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(previous ?? '')),
			env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await hash(token), account, now() + SESSION_SECONDS)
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
