import {
	ADMIN_SESSION,
	createSessionToken,
	DOOR_SESSION,
	isSessionCode,
	sessionConfigFrom,
	verifySessionToken,
	type SessionConfig,
} from './sessionToken'

const DOOR: SessionConfig = {
	code: 'Copper Lantern Harbour',
	secret: 'a'.repeat(32),
}
const ADMIN: SessionConfig = {
	code: 'Velvet Orchard Signal Tundra',
	secret: 'c'.repeat(32),
}
const NOW = Date.UTC(2026, 11, 2, 18, 0)
const HOUR = 60 * 60 * 1000

describe('sessionConfigFrom', () => {
	it('accepts a passphrase-length code and a long secret', () => {
		expect(
			sessionConfigFrom(DOOR_SESSION, { SCAN_STAFF_CODE: DOOR.code, SCAN_SESSION_SECRET: DOOR.secret }),
		).toEqual(DOOR)
		expect(sessionConfigFrom(ADMIN_SESSION, { ADMIN_CODE: ADMIN.code, ADMIN_SESSION_SECRET: ADMIN.secret })).toEqual(
			ADMIN,
		)
	})

	it.each([
		['no code', { SCAN_SESSION_SECRET: DOOR.secret }],
		['no secret', { SCAN_STAFF_CODE: DOOR.code }],
		['a PIN-length code', { SCAN_STAFF_CODE: '1234', SCAN_SESSION_SECRET: DOOR.secret }],
		['a code that is mostly spaces', { SCAN_STAFF_CODE: '  door   ', SCAN_SESSION_SECRET: DOOR.secret }],
		['a short code padded with spaces', { SCAN_STAFF_CODE: 'red  sky  now', SCAN_SESSION_SECRET: DOOR.secret }],
		['a short secret', { SCAN_STAFF_CODE: DOOR.code, SCAN_SESSION_SECRET: 'short' }],
	])('closes the scanner with %s', (_label, env) => {
		expect(sessionConfigFrom(DOOR_SESSION, env)).toBeNull()
	})

	it("needs a longer code for admin, and doesn't read the door's variables", () => {
		// 19 letters without spaces: enough for the door, not for admin
		const nineteen = 'Copper Lantern Harbou'
		expect(nineteen.replace(/\s/g, '')).toHaveLength(19)
		expect(sessionConfigFrom(DOOR_SESSION, { SCAN_STAFF_CODE: nineteen, SCAN_SESSION_SECRET: DOOR.secret })).not.toBeNull()
		expect(sessionConfigFrom(ADMIN_SESSION, { ADMIN_CODE: nineteen, ADMIN_SESSION_SECRET: ADMIN.secret })).toBeNull()
		expect(sessionConfigFrom(ADMIN_SESSION, { ADMIN_CODE: nineteen + 'r', ADMIN_SESSION_SECRET: ADMIN.secret })).not.toBeNull()
		expect(sessionConfigFrom(ADMIN_SESSION, { SCAN_STAFF_CODE: ADMIN.code, SCAN_SESSION_SECRET: ADMIN.secret })).toBeNull()
	})
})

describe('isSessionCode', () => {
	it('accepts the code, ignoring case and spaces', () => {
		expect(isSessionCode('Copper Lantern Harbour', DOOR)).toBe(true)
		expect(isSessionCode('  copper  lantern harbour ', DOOR)).toBe(true)
		expect(isSessionCode('copperlanternharbour', DOOR)).toBe(true)
		expect(isSessionCode('COPPERLANTERN HARBOUR', DOOR)).toBe(true)
	})

	it('rejects anything else', () => {
		expect(isSessionCode('Copper Lantern', DOOR)).toBe(false)
		expect(isSessionCode('Copper Lantern Harbor', DOOR)).toBe(false)
		expect(isSessionCode('', DOOR)).toBe(false)
	})
})

describe('session tokens', () => {
	it('round-trips a staff session that lasts 12 hours', () => {
		const token = createSessionToken(DOOR_SESSION, DOOR, NOW)
		expect(verifySessionToken(DOOR_SESSION, token, DOOR, NOW + HOUR)).toEqual({
			role: 'staff',
			expiresAt: NOW + 12 * HOUR,
		})
	})

	it('round-trips an admin session that lasts 2 hours', () => {
		const token = createSessionToken(ADMIN_SESSION, ADMIN, NOW)
		expect(verifySessionToken(ADMIN_SESSION, token, ADMIN, NOW + HOUR)).toEqual({
			role: 'admin',
			expiresAt: NOW + 2 * HOUR,
		})
		expect(verifySessionToken(ADMIN_SESSION, token, ADMIN, NOW + 2 * HOUR)).toBeNull()
	})

	it('expires', () => {
		const token = createSessionToken(DOOR_SESSION, DOOR, NOW)
		expect(verifySessionToken(DOOR_SESSION, token, DOOR, NOW + 12 * HOUR)).toBeNull()
	})

	it("never lets one area's session into the other", () => {
		const door = createSessionToken(DOOR_SESSION, DOOR, NOW)
		const admin = createSessionToken(ADMIN_SESSION, ADMIN, NOW)
		expect(verifySessionToken(ADMIN_SESSION, door, ADMIN, NOW)).toBeNull()
		expect(verifySessionToken(DOOR_SESSION, admin, DOOR, NOW)).toBeNull()
		// Even if both areas were ever given the same code and secret, the
		// signed role still keeps them apart
		expect(verifySessionToken(ADMIN_SESSION, door, DOOR, NOW)).toBeNull()
	})

	it('signs every device out when the code changes', () => {
		const token = createSessionToken(DOOR_SESSION, DOOR, NOW)
		expect(verifySessionToken(DOOR_SESSION, token, { ...DOOR, code: 'Velvet Orchard Signal' }, NOW)).toBeNull()
	})

	it('rejects a token signed with another secret', () => {
		const token = createSessionToken(DOOR_SESSION, { ...DOOR, secret: 'b'.repeat(32) }, NOW)
		expect(verifySessionToken(DOOR_SESSION, token, DOOR, NOW)).toBeNull()
	})

	it('rejects an edited payload — e.g. a pushed-back expiry, or a role swapped to admin', () => {
		const [, signature] = createSessionToken(DOOR_SESSION, DOOR, NOW).split('.')
		const later = Buffer.from(JSON.stringify({ role: 'staff', expiresAt: NOW + 1000 * HOUR })).toString('base64url')
		const promoted = Buffer.from(JSON.stringify({ role: 'admin', expiresAt: NOW + HOUR })).toString('base64url')
		expect(verifySessionToken(DOOR_SESSION, `${later}.${signature}`, DOOR, NOW)).toBeNull()
		expect(verifySessionToken(ADMIN_SESSION, `${promoted}.${signature}`, DOOR, NOW)).toBeNull()
	})

	it.each([undefined, '', 'garbage', 'a.b', 'a.b.c', `${'x'.repeat(10)}.`])('rejects %p', (token) => {
		expect(verifySessionToken(DOOR_SESSION, token, DOOR, NOW)).toBeNull()
	})
})
