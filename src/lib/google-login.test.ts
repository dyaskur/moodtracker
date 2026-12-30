import { beforeEach, expect, test, vi } from 'vitest';

const google = vi.hoisted(() => ({ signIn: vi.fn(), platform: 'android' }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => google.platform, isNativePlatform: () => true }, registerPlugin: () => google }));
const { pickAccount } = await import('./google-login.ts');

const token = 'd'.repeat(64);
const saved = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
const server = vi.fn();
vi.stubGlobal('fetch', server);
beforeEach(() => {
	saved.clear();
	google.platform = 'android';
	google.signIn.mockReset().mockResolvedValue({ idToken: 'signed' });
	server.mockReset().mockResolvedValueOnce(Response.json({ nonce: 'n', clientId: 'c' })).mockResolvedValueOnce(Response.json({ token }));
});

test("the phone's account picker gets the server's nonce, and the server its answer", async () => {
	expect(await pickAccount()).toBe('connected');
	expect(google.signIn).toHaveBeenCalledWith({ nonce: 'n', clientId: 'c' });
	expect(server.mock.calls.map(([url]) => url.split('/api/')[1])).toEqual(['auth/native/start', 'auth/native']);
	expect(JSON.parse(server.mock.calls[1][1].body)).toEqual({ idToken: 'signed' });
	expect(saved.get('cloud-token')).toBe(token);
});

test('closing the picker ends it, and anything else leaves it to the browser', async () => {
	google.signIn.mockRejectedValueOnce(new Error('cancelled'));
	expect(await pickAccount()).toBe('cancelled');
	server.mockReset().mockResolvedValueOnce(Response.json({ nonce: 'n', clientId: 'c' }));
	google.signIn.mockRejectedValueOnce(new Error('unavailable'));
	expect(await pickAccount()).toBe('unavailable');
	for (const replies of [
		[Response.json({ error: 'login_not_configured' }, { status: 503 })],
		[Response.json({ nonce: 'n', clientId: 'c' }), Response.json({ error: 'login_failed' }, { status: 400 })],
		[Response.json({ nonce: 'n', clientId: 'c' }), Response.json({ token: 'x' })]
	]) {
		server.mockReset();
		for (const reply of replies) server.mockResolvedValueOnce(reply);
		expect(await pickAccount()).toBe('unavailable');
	}
	server.mockReset().mockRejectedValue(new TypeError());
	expect(await pickAccount()).toBe('unavailable');
	server.mockReset();
	google.platform = 'ios';
	expect(await pickAccount()).toBe('unavailable');
	expect(server).not.toHaveBeenCalled();
	expect(saved.size).toBe(0);
});
