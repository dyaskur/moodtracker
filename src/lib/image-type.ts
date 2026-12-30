// The historical `jpeg` field stores original bytes in IndexedDB and JSON backups.
export function imageType(bytes: Uint8Array) {
	if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
	if (bytes.length >= 16 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
		&& String.fromCharCode(...bytes.subarray(8, 15)) === 'WEBPVP8' && [32, 76, 88].includes(bytes[15])) return 'image/webp';
}
