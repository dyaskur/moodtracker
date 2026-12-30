import { self } from '$app/service-worker';
import { version } from '$app/env';
import { immutable, assets, prerendered } from '$app/manifest';
import { resolve } from '$app/paths';

const CACHE = `app-${version}`;
const FILES = [...immutable, ...assets, ...prerendered].map(({ path }) => resolve(path as '/'))
	.filter((path) => !path.endsWith('.html')); // the privacy pages are only online, and the host redirects these names

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()) // or the very first visit stays online-only until it is reloaded
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
	event.respondWith(
		caches.open(CACHE).then(async (cache) => (await cache.match(url.pathname)) ?? fetch(event.request))
	);
});
