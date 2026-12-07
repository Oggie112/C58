import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ZXING_WASM_SHA256, ZXING_WASM_VERSION } from 'barcode-detector/ponyfill'

// lib/qrDetector.ts asks for /zxing/zxing_reader-<version>.wasm. This proves
// the install step puts exactly that file there, and that it's the binary
// the installed decoder expects — not a stale copy from an older version.
describe('copy-zxing-wasm', () => {
	let target: string

	beforeEach(() => {
		target = mkdtempSync(path.join(tmpdir(), 'zxing-'))
	})

	afterEach(() => {
		rmSync(target, { recursive: true, force: true })
	})

	it('copies the decoder the installed package expects, named by its version', () => {
		execFileSync(process.execPath, [path.join(__dirname, 'copy-zxing-wasm.mjs'), target])

		const fileName = `zxing_reader-${ZXING_WASM_VERSION}.wasm`
		expect(readdirSync(target)).toEqual([fileName])
		const hash = createHash('sha256').update(readFileSync(path.join(target, fileName))).digest('hex')
		expect(hash).toBe(ZXING_WASM_SHA256)
	})
})
