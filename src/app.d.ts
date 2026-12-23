import type { DndEvent } from 'svelte-dnd-action';

declare module 'svelte/elements' {
	// Events sent by svelte-dnd-action.
	interface DOMAttributes<T extends EventTarget> {
		onconsider?: (event: CustomEvent<DndEvent<any>> & { currentTarget: EventTarget & T }) => void;
		onfinalize?: (event: CustomEvent<DndEvent<any>> & { currentTarget: EventTarget & T }) => void;
	}
}
