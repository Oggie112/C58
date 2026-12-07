// Copies the QR decoder's WebAssembly binary into public/, so the door
// scanner loads it from our own site instead of the jsDelivr CDN (the
// package's default): one less third party the door depends on, and no
// outside request from the scanner. Runs on `npm install` (postinstall),
// so the copy always matches the installed version. The version is in the
// file name, so an upgrade can't be served a cached old binary.
//
// Only used where the phone has no built-in QR decoder (e.g. iPhone
// Safari); Chrome on Android uses its own. See lib/qrDetector.ts.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)

export function zxingWasmSource() {
	// The package exports the binary but not its package.json, so the
	// version is read from the file beside it: <package>/dist/reader/…
	const file = require.resolve('zxing-wasm/reader/zxing_reader.wasm')
	const packageDir = path.resolve(path.dirname(file), '..', '..')
	const { version } = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'))
	return { version, file }
}

export function copyZxingWasm(targetDir) {
	const { version, file } = zxingWasmSource()
	mkdirSync(targetDir, { recursive: true })
	const target = path.join(targetDir, `zxing_reader-${version}.wasm`)
	copyFileSync(file, target)
	return target
}

// Run directly: postinstall, into public/zxing; the test passes a temporary
// folder as the first argument instead
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
	const target = copyZxingWasm(process.argv[2] ?? path.join(webDir, 'public', 'zxing'))
	console.log(`Copied the QR decoder to ${path.relative(webDir, target)}`)
}
