import { Capacitor, registerPlugin } from '@capacitor/core';
import { callApi } from './cloud-api.ts';

const PRODUCT = 'cloud_lifetime';
export interface Offer { price: string; launch: boolean }
interface Receipt { product: typeof PRODUCT; token: string; pending: boolean; acknowledged: boolean }

/** Our own Android code. Prices come from Google Play, in the person's currency. */
const Play = registerPlugin<{
	offers(options: { product: typeof PRODUCT; launch: boolean }): Promise<Offer>;
	buy(options: { product: typeof PRODUCT; launch: boolean; price: string; account: string }): Promise<{ receipts: Receipt[] }>;
	restore(): Promise<{ receipts: Receipt[] }>;
}>('PlayStore');
export const hasPlay = Capacitor.getPlatform() === 'android';
export const findOffer = (launch: boolean) => Play.offers({ product: PRODUCT, launch });

// Google refunds a purchase that our server doesn't confirm within three days, so an unfinished one is tried again at the next start.
const UNFINISHED = 'play-unfinished';
export const forgetPurchase = () => localStorage.removeItem(UNFINISHED);
export const unfinished = () => hasPlay && localStorage.getItem(UNFINISHED) !== null;

let checkout = false; // Google's sheet is open, so nothing found meanwhile settles it

const post = (path: string, account: string, body: object = {}) => callApi(`billing/${path}`, {
	method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Moodtracker-Account': account }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000)
});

/** Only the server decides what a purchase is worth. */
async function redeem(receipts: Receipt[], account: string, all: boolean): Promise<'done' | 'pending' | 'none'> {
	let done = false;
	let refused = false;
	for (const { product, token, pending } of receipts) {
		if (pending) continue;
		const response = await post('verify', account, { product, token }).catch(() => { throw new Error('purchase_unfinished'); });
		if (response.status === 403) { refused = true; continue; } // bought with another StarMood account, or refunded
		if (!response.ok) throw new Error('purchase_unfinished');
		done = true;
	}
	const pending = receipts.some((receipt) => receipt.pending);
	if (pending) localStorage.setItem(UNFINISHED, receipts.find((receipt) => receipt.pending)!.product);
	else if (all && !checkout) localStorage.removeItem(UNFINISHED);
	if (done) return 'done';
	if (pending) return 'pending';
	if (refused) throw new Error('purchase_refused');
	return 'none';
}

let looked = -Infinity;
/** Finds a purchase made on another phone or confirmed while the app was closed. Google refunds an unacknowledged purchase after three days. */
export async function findPurchases(account: string, free: boolean) {
	if (!hasPlay || checkout || Date.now() - looked < 10 * 60_000) return false;
	looked = Date.now();
	const receipts = (await Play.restore()).receipts.filter(({ pending, acknowledged }) => !pending && (free || !acknowledged));
	return receipts.length > 0 && await redeem(receipts, account, false) === 'done';
}

export const restorePurchases = async (account: string) => redeem((await Play.restore()).receipts, account, true);

export async function buy(offer: Offer, account: string) {
	if (offer.launch) {
		const response = await post('reserve', account);
		if (!response.ok) throw new Error('store_unavailable');
		if (!(await response.json()).launch) throw new Error('changed');
	}
	// An earlier purchase can still be waiting. Only a restore sees them all, so only that settles it.
	const waiting = unfinished();
	localStorage.setItem(UNFINISHED, PRODUCT);
	let receipts: Receipt[];
	checkout = true;
	try { ({ receipts } = await Play.buy({ product: PRODUCT, ...offer, account })); }
	catch (error) {
		const code = error instanceof Error ? error.message : '';
		if (!waiting && (code === 'cancelled' || code === 'changed')) localStorage.removeItem(UNFINISHED);
		throw new Error(['cancelled', 'changed'].includes(code) ? code : 'store_unavailable');
	} finally { checkout = false; }
	return redeem(receipts, account, !waiting);
}
