import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Code-based sign-in for staff areas: one shared code per area, no accounts.
// Signing in sets a signed cookie; every page and action in the area checks
// it. Pure functions here, so they're testable without a request; the
// cookie reading and writing live in sessionAuth.ts.
//
// Each area is a SessionKind with its own code, secret, cookie and lifetime,
// so a leaked door code can't open the admin side, and either can be
// changed without signing the other out.

export type SessionRole = 'staff' | 'admin'

export interface SessionKind {
	role: SessionRole
	// What sign-in says when the area isn't configured, and logs name
	name: string
	codeEnv: string
	secretEnv: string
	// Fail closed below this, counted without spaces (as the code is
	// compared). A passphrase of random words, not a PIN
	minCodeLength: number
	hours: number
	cookie: string
	// The cookie is sent to this path only, and it's the area's home
	path: string
	loginPath: string
	// Failed sign-ins share checkout's rate-limit table under this prefix
	rateLimitPrefix: string
}

// The door scanner (9API.2). Long enough for a night on the door, short
// enough that a lost phone doesn't stay signed in for long
export const DOOR_SESSION: SessionKind = {
	role: 'staff',
	name: 'The scanner',
	codeEnv: 'SCAN_STAFF_CODE',
	secretEnv: 'SCAN_SESSION_SECRET',
	minCodeLength: 12,
	hours: 12,
	cookie: 'c58_scan',
	path: '/scan',
	loginPath: '/scan/login',
	rateLimitPrefix: 'scan-login:',
}

// Orders and refunds (10API.4), for the 2–3 people who refund. Can move
// money, so a longer code (four random words) and a short session
export const ADMIN_SESSION: SessionKind = {
	role: 'admin',
	name: 'Admin',
	codeEnv: 'ADMIN_CODE',
	secretEnv: 'ADMIN_SESSION_SECRET',
	minCodeLength: 20,
	hours: 2,
	cookie: 'c58_admin',
	path: '/admin',
	loginPath: '/admin/login',
	rateLimitPrefix: 'admin-login:',
}

// The secret only signs cookies, so it's random
const MIN_SESSION_SECRET_LENGTH = 32

export interface SessionConfig {
	code: string
	secret: string
}

export interface Session {
	role: SessionRole
	expiresAt: number
}

// Typed on a phone: ignore case and spaces, so "Copper Lantern Harbour",
// "copper lantern harbour" and "copperlanternharbour" all match
function normaliseCode(code: string): string {
	return code.replace(/\s+/g, '').toLowerCase()
}

export function sessionConfigFrom(kind: SessionKind, env: Record<string, string | undefined>): SessionConfig | null {
	const code = env[kind.codeEnv]
	const secret = env[kind.secretEnv]
	if (!code || normaliseCode(code).length < kind.minCodeLength) return null
	if (!secret || secret.length < MIN_SESSION_SECRET_LENGTH) return null
	return { code, secret }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest()

// Constant time: hashing first gives timingSafeEqual equal-length inputs,
// so neither the code nor its length leaks through response timing
export function isSessionCode(attempt: string, config: SessionConfig): boolean {
	return timingSafeEqual(sha256(normaliseCode(attempt)), sha256(normaliseCode(config.code)))
}

// The signature covers the code as well as the payload, so changing the
// code signs every device out, not just new sign-ins
function sign(payload: string, config: SessionConfig): Buffer {
	return createHmac('sha256', config.secret).update(sha256(normaliseCode(config.code))).update(payload).digest()
}

export function createSessionToken(kind: SessionKind, config: SessionConfig, now: number): string {
	const session: Session = { role: kind.role, expiresAt: now + kind.hours * 60 * 60 * 1000 }
	const payload = Buffer.from(JSON.stringify(session)).toString('base64url')
	return `${payload}.${sign(payload, config).toString('base64url')}`
}

export function verifySessionToken(
	kind: SessionKind,
	token: string | undefined,
	config: SessionConfig,
	now: number,
): Session | null {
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
	// Its own area's role only, even if two areas were ever given the same
	// code and secret
	if (!isSession(session) || session.role !== kind.role || session.expiresAt <= now) return null
	return session
}

function isSession(value: unknown): value is Session {
	if (typeof value !== 'object' || value === null) return false
	const candidate = value as Record<string, unknown>
	return (candidate.role === 'staff' || candidate.role === 'admin') && typeof candidate.expiresAt === 'number'
}
