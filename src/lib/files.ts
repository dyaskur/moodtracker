import { iPhone } from './install.svelte.ts';

/** Whether to offer the phone's share menu. An iPhone takes any file there. Elsewhere only pictures: Chrome refuses a backup file, and only after the tap. */
export const canShare = (file: File) => (iPhone || file.type.startsWith('image/')) && !!navigator.canShare?.({ files: [file] });

/** Returns whether it went anywhere: false when the person closed the menu. Call it straight from a tap, or the browser refuses. */
export const share = (file: File) =>
	navigator.share({ files: [file] }).then(() => true, (error) => {
		if (error.name === 'AbortError') return false;
		throw error;
	});

export function download(file: File) {
	const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // the browser reads the file after the click
}

/** '640 KB', '12.4 MB' */
export const size = (bytes: number) => (bytes < 1e6 ? `${Math.ceil(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
