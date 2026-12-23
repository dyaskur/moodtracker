// What settings.svelte.ts reads at the start, which Node doesn't have.
Object.assign(globalThis, { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {} });
