import { Capacitor, registerPlugin } from '@capacitor/core';

/** The website calls its own origin with a cookie. The phone app has another origin, and sends a token instead. */
export const native = Capacitor.isNativePlatform();
export const API = native ? 'https://starmood.gj.lc/api/' : '/api/';
const TOKEN = 'cloud-token';


/** Our own Android code. The web view's storage goes into Android's backups, and a login must not: whoever restores one would be signed in. */
const Store = registerPlugin<{ get(): Promise<{ token?: string }>; set(options: { token: string }): Promise<void>; clear(): Promise<void> }>('SessionStore');
const android = () => Capacitor.getPlatform() === 'android';
let current: Promise<string | null> | undefined;

async function load() {
	try {
		let token = (await Store.get()).token ?? null;
		const old = localStorage.getItem(TOKEN); // from a version that kept it there
		if (!token && old) await Store.set({ token: token = old });
		localStorage.removeItem(TOKEN);
		return token;
	} catch {
		current = undefined; // tried again with the next request
		return localStorage.getItem(TOKEN);
	}
}
const readToken = async () => (!native ? null : android() ? (current ??= load()) : localStorage.getItem(TOKEN));

export async function keepToken(token: string) {
	if (!android()) return localStorage.setItem(TOKEN, token);
	await readToken(); // or an old one could still be moved over this one
	await Store.set({ token });
	localStorage.removeItem(TOKEN);
	current = Promise.resolve(token);
}
export async function forgetToken() {
	localStorage.removeItem(TOKEN);
	if (!android()) return;
	await readToken();
	current = Promise.resolve(null);
	await Store.clear();
}

export async function callApi(path: string, options?: RequestInit) {
	const token = await readToken();
	const response = await fetch(API + path, { cache: 'no-store', ...options, headers: { ...options?.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
	// A late answer to an old token must not remove a newer one.
	if (response.status === 401 && token && await readToken() === token) await forgetToken().catch(() => {}); // the server refuses it anyway
	return response;
}
