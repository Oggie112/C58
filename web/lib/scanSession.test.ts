import { createSessionToken, isStaffCode, scanConfigFrom, verifySessionToken, type ScanConfig } from './scanSession'

const CONFIG: ScanConfig = {
	staffCode: 'Copper Lantern Harbour',
	sessionSecret: 'a'.repeat(32),
}
const NOW = Date.UTC(2026, 11, 2, 18, 0)
const HOUR = 60 * 60 * 1000

describe('scanConfigFrom', () => {
	it('accepts a passphrase-length code and a long secret', () => {
		expect(scanConfigFrom({ SCAN_STAFF_CODE: CONFIG.staffCode, SCAN_SESSION_SECRET: CONFIG.sessionSecret })).toEqual(CONFIG)
	})

	it.each([
		['no code', { SCAN_SESSION_SECRET: CONFIG.sessionSecret }],
		['no secret', { SCAN_STAFF_CODE: CONFIG.staffCode }],
		['a PIN-length code', { SCAN_STAFF_CODE: '1234', SCAN_SESSION_SECRET: CONFIG.sessionSecret }],
		['a code that is mostly spaces', { SCAN_STAFF_CODE: '  door   ', SCAN_SESSION_SECRET: CONFIG.sessionSecret }],
		['a short code padded with spaces', { SCAN_STAFF_CODE: 'red  sky  now', SCAN_SESSION_SECRET: CONFIG.sessionSecret }],
		['a short secret', { SCAN_STAFF_CODE: CONFIG.staffCode, SCAN_SESSION_SECRET: 'short' }],
	])('closes the scanner with %s', (_label, env) => {
		expect(scanConfigFrom(env)).toBeNull()
	})
})

describe('isStaffCode', () => {
	it('accepts the code, ignoring case and spaces', () => {
		expect(isStaffCode('Copper Lantern Harbour', CONFIG)).toBe(true)
		expect(isStaffCode('  copper  lantern harbour ', CONFIG)).toBe(true)
		expect(isStaffCode('copperlanternharbour', CONFIG)).toBe(true)
		expect(isStaffCode('COPPERLANTERN HARBOUR', CONFIG)).toBe(true)
	})

	it('rejects anything else', () => {
		expect(isStaffCode('Copper Lantern', CONFIG)).toBe(false)
		expect(isStaffCode('Copper Lantern Harbor', CONFIG)).toBe(false)
		expect(isStaffCode('', CONFIG)).toBe(false)
	})
})

describe('session tokens', () => {
	it('round-trips a staff session that lasts 12 hours', () => {
		const token = createSessionToken(CONFIG, NOW)
		expect(verifySessionToken(token, CONFIG, NOW + HOUR)).toEqual({ role: 'staff', expiresAt: NOW + 12 * HOUR })
	})

	it('expires', () => {
		const token = createSessionToken(CONFIG, NOW)
		expect(verifySessionToken(token, CONFIG, NOW + 12 * HOUR)).toBeNull()
	})

	it('signs every device out when the staff code changes', () => {
		const token = createSessionToken(CONFIG, NOW)
		expect(verifySessionToken(token, { ...CONFIG, staffCode: 'Velvet Orchard Signal' }, NOW)).toBeNull()
	})

	it('rejects a token signed with another secret', () => {
		const token = createSessionToken({ ...CONFIG, sessionSecret: 'b'.repeat(32) }, NOW)
		expect(verifySessionToken(token, CONFIG, NOW)).toBeNull()
	})

	it('rejects an edited payload — e.g. a pushed-back expiry', () => {
		const [, signature] = createSessionToken(CONFIG, NOW).split('.')
		const forged = Buffer.from(JSON.stringify({ role: 'staff', expiresAt: NOW + 1000 * HOUR })).toString('base64url')
		expect(verifySessionToken(`${forged}.${signature}`, CONFIG, NOW)).toBeNull()
	})

	it.each([undefined, '', 'garbage', 'a.b', 'a.b.c', `${'x'.repeat(10)}.`])('rejects %p', (token) => {
		expect(verifySessionToken(token, CONFIG, NOW)).toBeNull()
	})
})
