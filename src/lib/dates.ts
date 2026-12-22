const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key: string) => {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d);
};

const format = (options: Intl.DateTimeFormatOptions) => (key: string) => fromKey(key).toLocaleDateString('en-US', options);
export const longDate = format({ weekday: 'long', month: 'long', day: 'numeric' }); // Tuesday, December 22
export const shortDate = format({ weekday: 'short', month: 'short', day: 'numeric' }); // Tue, Dec 22
export const monthName = format({ month: 'long', year: 'numeric' }); // December 2026
export const weekday = format({ weekday: 'short' }); // Tue
