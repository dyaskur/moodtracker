import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { finishLogin, loginAddress } from './app-login.ts';

const code = 'c'.repeat(64);
const token = 'd'.repeat(64);
const link = `com.yaskur.moodtracker://auth?code=${code}`;
let saved: Map<string, string>;
const answer = vi.fn();
beforeEach(() => {
	saved = new Map();
	vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
	vi.stubGlobal('fetch', answer);
	answer.mockReset().mockImplementation(async () => Response.json({ token }));
});
afterEach(() => vi.unstubAllGlobals());

test('a login sends the verifier behind its challenge, and works once', async () => {
	const challenge = new URL(await loginAddress(), 'https://x.test').searchParams.get('app');
	expect(await finishLogin(link)).toBe('connected');
	const sent = JSON.parse(answer.mock.calls[0][1].body);
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sent.verifier)));
	expect(sent.code).toBe(code);
	expect(Buffer.from(digest).toString('hex')).toBe(challenge);
	expect(saved.get('cloud-token')).toBe(token);
	expect(await finishLogin(link)).toBeUndefined();
	expect(answer).toHaveBeenCalledTimes(1);
});

test('links that nobody asked for, or that are not logins, do nothing', async () => {
	expect(await finishLogin(link)).toBeUndefined();
	await loginAddress();
	for (const other of ['starmood://checkin/3', 'com.yaskur.moodtracker://auth?code=1', `${link}&x=1`, `https://evil.test/?${link}`]) expect(await finishLogin(other)).toBeUndefined();
	expect(answer).not.toHaveBeenCalled();
	expect(await finishLogin(link)).toBe('connected'); // the login still waits
});

test('a refused, offline or cancelled login keeps no token', async () => {
	for (const reply of [async () => Response.json({ error: 'login_failed' }, { status: 400 }), async () => { throw new TypeError(); }, async () => Response.json({ token: 'x' })]) {
		answer.mockImplementation(reply);
		await loginAddress();
		expect(await finishLogin(link)).toBe('login_failed');
	}
	await loginAddress();
	expect(await finishLogin('com.yaskur.moodtracker://auth?error=login_failed')).toBe('login_failed');
	expect(saved.size).toBe(0);
});
