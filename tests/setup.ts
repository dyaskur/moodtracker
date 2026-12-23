// What settings.svelte.ts reads at the start, which Node doesn't have.
Object.assign(globalThis, { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {} });
Object.defineProperty(navigator, 'language', { value: 'en-US' }); // or the tests would run in the language of the computer
