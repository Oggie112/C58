// QR decoding for the door scanner (9UI.1), in the browser. The phone's own
// BarcodeDetector where it has one that reads QR codes (Chrome on Android);
// otherwise barcode-detector's WebAssembly build of ZXing (iPhone Safari,
// desktop Windows), loaded only then, from our own /zxing/ copy rather
// than its default CDN (scripts/copy-zxing-wasm.mjs).

export interface QrDetector {
	detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>
}

interface BarcodeDetectorClass {
	new (options: { formats: string[] }): QrDetector
	getSupportedFormats(): Promise<string[]>
}

export async function createQrDetector(): Promise<QrDetector> {
	const native = (globalThis as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector
	if (native && (await native.getSupportedFormats()).includes('qr_code')) {
		return new native({ formats: ['qr_code'] })
	}

	const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } = await import('barcode-detector/ponyfill')
	prepareZXingModule({
		overrides: {
			locateFile: (file: string, prefix: string) =>
				file.endsWith('.wasm') ? `/zxing/zxing_reader-${ZXING_WASM_VERSION}.wasm` : prefix + file,
		},
	})
	return new BarcodeDetector({ formats: ['qr_code'] })
}
