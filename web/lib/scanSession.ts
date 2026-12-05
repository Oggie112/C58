import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Door-scanner access (9API.2): one shared staff code, no accounts. Signing
// in sets a signed cookie; every scanner page and action checks it.
// Pure functions here, so they're testable without a request; the cookie
// reading and writing live in scanAuth.ts.

export const SCAN_SESSION_COOKIE = 'c58_scan'
// Long enough for a night on the door, short enough that a lost phone
// doesn't stay signed in for long
export const SCAN_SESSION_HOURS = 12

// Fail closed below these. The code is the only thing standing between the
// public and the ticket list, so it should be a passphrase (e.g. three
// random words), not a PIN; the secret only signs cookies, so it's random.
const MIN_STAFF_CODE_LENGTH = 12
const MIN_SESSION_SECRET_LENGTH = 32

export interface ScanConfig {
	staffCode: string
	sessionSecret: string
}

// Room for the admin role (Phase B) without changing the cookie format
export interface ScanSession {
	role: 'staff'
	expiresAt: number
}

// Typed on a phone at the door: ignore case and spaces, so "Copper Lantern
// Harbour", "copper lantern harbour" and "copperlanternharbour" all match
function normaliseCode(code: string): string {
	return code.replace(/\s+/g, '').toLowerCase()
}

export function scanConfigFrom(env: Record<string, string | undefined>): ScanConfig | null {
	const staffCode = env.SCAN_STAFF_CODE
	const sessionSecret = env.SCAN_SESSION_SECRET
	// Measured as compared, so spaces can't pad a short code past the minimum
	if (!staffCode || normaliseCode(staffCode).length < MIN_STAFF_CODE_LENGTH) return null
	if (!sessionSecret || sessionSecret.length < MIN_SESSION_SECRET_LENGTH) return null
	return { staffCode, sessionSecret }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest()

// Constant time: hashing first gives timingSafeEqual equal-length inputs,
// so neither the code nor its length leaks through response timing
export function isStaffCode(attempt: string, config: ScanConfig): boolean {
	return timingSafeEqual(sha256(normaliseCode(attempt)), sha256(normaliseCode(config.staffCode)))
}

// The signature covers the staff code as well as the payload, so changing
// SCAN_STAFF_CODE signs every device out, not just new sign-ins
function sign(payload: string, config: ScanConfig): Buffer {
	return createHmac('sha256', config.sessionSecret)
		.update(sha256(normaliseCode(config.staffCode)))
		.update(payload)
		.digest()
}

export function createSessionToken(config: ScanConfig, now: number): string {
	const session: ScanSession = { role: 'staff', expiresAt: now + SCAN_SESSION_HOURS * 60 * 60 * 1000 }
	const payload = Buffer.from(JSON.stringify(session)).toString('base64url')
	return `${payload}.${sign(payload, config).toString('base64url')}`
}

export function verifySessionToken(token: string | undefined, config: ScanConfig, now: number): ScanSession | null {
	if (!token) return null
	const [payload, signature, ...rest] = token.split('.')
	if (!payload || !signature || rest.length > 0) return null

	const expected = sign(payload, config)
	const actual = Buffer.from(signature, 'base64url')
	if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null

	// Signed by us, so the JSON is ours, but checked anyway
	let session: unknown
	try {
		session = JSON.parse(Buffer.from(payload, 'base64url').toString())
	} catch {
		return null
	}
	if (!isScanSession(session) || session.expiresAt <= now) return null
	return session
}

function isScanSession(value: unknown): value is ScanSession {
	if (typeof value !== 'object' || value === null) return false
	const candidate = value as Record<string, unknown>
	return candidate.role === 'staff' && typeof candidate.expiresAt === 'number'
}
