import { API, callApi, keepToken } from './cloud-api.ts';

// Saved, because the phone may close the app while its browser is open.
const VERIFIER = 'cloud-login';
const HEX = /^[a-f0-9]{64}$/;
const hex = (bytes: Uint8Array) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');

/** Google refuses to sign in inside an app's web view, so this address opens in the phone's browser. */
export async function loginAddress() {
	const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
	const challenge = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
	localStorage.setItem(VERIFIER, verifier);
	return `${API}auth/google?app=${challenge}`;
}

/** Any app or page can open these links, so one counts only while this app waits for a login. Undefined: not for us. */
export async function finishLogin(link: string): Promise<'connected' | 'login_failed' | undefined> {
	const match = /^com\.yaskur\.moodtracker:\/\/auth\/?\?(?:code=([a-f0-9]{64})|error=login_failed)$/.exec(link);
	const verifier = localStorage.getItem(VERIFIER);
	if (!match || !verifier) return;
	localStorage.removeItem(VERIFIER);
	if (!match[1]) return 'login_failed';
	try {
		const response = await callApi('auth/app', {
			method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: match[1], verifier }), signal: AbortSignal.timeout(30_000)
		});
		const { token } = await response.json();
		if (!response.ok || typeof token !== 'string' || !HEX.test(token)) return 'login_failed';
		await keepToken(token);
		return 'connected';
	} catch { return 'login_failed'; }
}
