import { goto } from '$app/navigation';

const atStart = history.length; // what is longer than this was opened in the app

/** Goes back to the screen the person came from, at the same scroll position, or to the calendar if there is none. */
export const goBack = () => ((window.navigation?.canGoBack ?? history.length > atStart) ? history.back() : goto('/')); // iPhones before iOS 26.2 only have the length
