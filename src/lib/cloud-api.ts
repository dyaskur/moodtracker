import { Capacitor } from '@capacitor/core';

/** The website calls its own origin with a cookie. The phone app has another origin, and sends a token instead. */
export const native = Capacitor.isNativePlatform();
export const API = native ? 'https://moodtracker.gj.lc/api/' : '/api/';
const TOKEN = 'cloud-token';

export async function callApi(path: string, options?: RequestInit) {
	const token = native ? localStorage.getItem(TOKEN) : null;
	const response = await fetch(API + path, { cache: 'no-store', ...options, headers: { ...options?.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
	// A late answer to an old token must not remove a newer one.
	if (response.status === 401 && token && localStorage.getItem(TOKEN) === token) forgetToken();
	return response;
}
export const keepToken = (token: string) => localStorage.setItem(TOKEN, token);
export const forgetToken = () => localStorage.removeItem(TOKEN);
