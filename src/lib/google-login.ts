import { Capacitor, registerPlugin } from '@capacitor/core';
import { callApi, keepToken } from './cloud-api.ts';

/** Our own Android code: Google's sheet with the accounts on this phone. */
const Google = registerPlugin<{ signIn(options: { clientId: string; nonce: string }): Promise<{ idToken: string }> }>('GoogleLogin');
const HEX = /^[a-f0-9]{64}$/;

async function post(path: string, body: object = {}) {
	const response = await callApi(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
	if (!response.ok) throw new Error('login_failed');
	return response.json();
}

/** Signs in without leaving the app. 'unavailable' means the browser can still do it, as on a phone without Google Play services. */
export async function pickAccount(): Promise<'connected' | 'cancelled' | 'unavailable'> {
	if (Capacitor.getPlatform() !== 'android') return 'unavailable';
	try {
		const { nonce, clientId } = await post('auth/native/start');
		const { idToken } = await Google.signIn({ nonce, clientId });
		const { token } = await post('auth/native', { idToken });
		if (typeof token !== 'string' || !HEX.test(token)) return 'unavailable';
		await keepToken(token);
		return 'connected';
	} catch (error) { return error instanceof Error && error.message === 'cancelled' ? 'cancelled' : 'unavailable'; }
}
