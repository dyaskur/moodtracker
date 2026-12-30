import { beforeEach, expect, test, vi } from 'vitest';

const play = vi.hoisted(() => ({ offers: vi.fn(), buy: vi.fn(), restore: vi.fn(), manage: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true }, registerPlugin: () => play }));
const { buy, findPurchases, restorePurchases, unfinished } = await import('./play-store.ts');

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
const server = vi.fn();
vi.stubGlobal('fetch', server);
const receipt = (extra = {}) => ({ receipts: [{ product: 'cloud_lifetime', token: 'one', pending: false, acknowledged: false, ...extra }] });
const answer = (status: number, body = {}) => new Response(JSON.stringify(body), { status });
const paths = () => server.mock.calls.map(([url]) => url.split('/api/')[1]);

beforeEach(() => { saved.clear(); vi.resetAllMocks(); });

test('the launch price is held before checkout, and the server confirms the purchase for this account', async () => {
	server.mockResolvedValueOnce(answer(200, { launch: true })).mockResolvedValueOnce(answer(200));
	play.buy.mockResolvedValue(receipt());
	expect(await buy('cloud_lifetime', { price: '$2.99', launch: true }, 'me')).toBe('done');
	expect(paths()).toEqual(['billing/reserve', 'billing/verify']);
	expect(server.mock.calls[1][1].headers['X-Moodtracker-Account']).toBe('me');
	expect(play.buy).toHaveBeenCalledWith({ product: 'cloud_lifetime', price: '$2.99', launch: true, account: 'me' });
	expect(unfinished()).toBe(false);

	server.mockResolvedValueOnce(answer(200, { launch: false }));
	await expect(buy('cloud_lifetime', { price: '$2.99', launch: true }, 'me')).rejects.toThrow('changed');
	expect(play.buy).toHaveBeenCalledTimes(1); // sold out, so no checkout
});

test('a paid purchase that the server could not confirm is finished later', async () => {
	server.mockResolvedValueOnce(answer(503));
	play.buy.mockResolvedValue(receipt());
	await expect(buy('cloud_premium', { price: '$4.99', launch: false }, 'me')).rejects.toThrow('purchase_unfinished');
	expect(unfinished()).toBe(true);
	server.mockResolvedValueOnce(answer(200));
	play.restore.mockResolvedValue(receipt());
	expect(await restorePurchases('me')).toBe('done');
	expect(unfinished()).toBe(false);
	server.mockRejectedValueOnce(new TypeError('offline')); // right after paying
	await expect(buy('cloud_premium', { price: '$4.99', launch: false }, 'me')).rejects.toThrow('purchase_unfinished');
	expect(unfinished()).toBe(true);
});

test('a pending payment waits, and a cancelled one is forgotten', async () => {
	play.buy.mockResolvedValueOnce(receipt({ pending: true }));
	expect(await buy('cloud_lifetime', { price: '$5.99', launch: false }, 'me')).toBe('pending');
	expect(server).not.toHaveBeenCalled();
	expect(unfinished()).toBe(true);
	const cancel = async () => {
		play.buy.mockRejectedValueOnce(new Error('cancelled'));
		await expect(buy('cloud_lifetime', { price: '$5.99', launch: false }, 'me')).rejects.toThrow('cancelled');
	};
	await cancel();
	expect(unfinished()).toBe(true); // the first payment is still waiting
	server.mockResolvedValue(answer(200));
	play.buy.mockResolvedValueOnce(receipt({ product: 'cloud_premium' }));
	expect(await buy('cloud_premium', { price: '$4.99', launch: false }, 'me')).toBe('done');
	expect(unfinished()).toBe(true);
	play.restore.mockResolvedValue(receipt());
	await restorePurchases('me');
	await cancel();
	expect(unfinished()).toBe(false);
});

test("another account's purchase gives nothing", async () => {
	play.restore.mockResolvedValue(receipt());
	server.mockResolvedValue(answer(403));
	await expect(restorePurchases('me')).rejects.toThrow('purchase_refused');
	play.restore.mockResolvedValue({ receipts: [] });
	expect(await restorePurchases('me')).toBe('none');
});

test('coming back online during checkout does not lose a payment that is still pending', async () => {
	const sheet = Promise.withResolvers<object>();
	play.buy.mockReturnValueOnce(sheet.promise);
	const buying = buy('cloud_lifetime', { price: '$5.99', launch: false }, 'me');
	play.restore.mockResolvedValue({ receipts: [] });
	expect(await restorePurchases('me')).toBe('none');
	expect(unfinished()).toBe(true);
	sheet.resolve(receipt({ pending: true }));
	expect(await buying).toBe('pending');
	expect(unfinished()).toBe(true);
	await restorePurchases('me');
	expect(unfinished()).toBe(false);
});

test('a subscription started again in the Play Store is confirmed without opening Settings', async () => {
	vi.useFakeTimers();
	play.restore.mockResolvedValue({ receipts: [...receipt({ acknowledged: true }).receipts, ...receipt({ product: 'cloud_premium', token: 'two' }).receipts] });
	server.mockImplementation(async () => answer(200));
	expect(await findPurchases('me', false)).toBe(true);
	expect(server.mock.calls.map(([, { body }]) => JSON.parse(body).token)).toEqual(['two']);
	expect(await findPurchases('me', false)).toBe(false); // not at every return to the app
	vi.advanceTimersByTime(11 * 60_000);
	await findPurchases('me', true);
	expect(server).toHaveBeenCalledTimes(3);
	vi.useRealTimers();
});
