import { goto } from '$app/navigation';
import { checkSession, synchronize } from './sync.ts';

/** Shows Settings after a login in the app, whichever way it went. */
export async function showLogin(result: 'connected' | 'login_failed') {
	if (result === 'connected') await checkSession().catch(() => {}); // Settings checks again and shows any problem
	await goto(`/settings?sync=${result}`, { replace: true });
	if (result === 'connected') void synchronize(); // continues a journal that was already connected
}
