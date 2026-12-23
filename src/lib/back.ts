import { goto } from '$app/navigation';

/** Goes back to the screen the person came from, at the same scroll position, or to the calendar if there is none. */
export const goBack = () => (window.navigation?.canGoBack ? history.back() : goto('/'));
