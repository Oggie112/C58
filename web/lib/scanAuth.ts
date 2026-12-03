import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
	createSessionToken,
	scanConfigFrom,
	SCAN_SESSION_COOKIE,
	SCAN_SESSION_HOURS,
	verifySessionToken,
	type ScanConfig,
	type ScanSession,
} from './scanSession'

// The request side of scanSession.ts. Every scanner page and server action
// calls requireScanSession() itself: a layout's check doesn't cover server
// actions, which can be called directly.

// null when SCAN_STAFF_CODE or SCAN_SESSION_SECRET is missing or too short:
// sign-in is refused and no session is valid, so the scanner is closed
export function scanConfig(): ScanConfig | null {
	return scanConfigFrom(process.env)
}

// Reads the cookie before anything else, even when the scanner isn't
// configured: that's what makes a page calling this render per request.
// Returning early without it let the build prerender /scan as a permanent
// redirect to sign-in. The clock is read after cookies() too, so only ever
// at request time.
export async function getScanSession(): Promise<ScanSession | null> {
	const token = (await cookies()).get(SCAN_SESSION_COOKIE)?.value
	const config = scanConfig()
	if (!config) return null
	return verifySessionToken(token, config, Date.now())
}

export async function requireScanSession(): Promise<ScanSession> {
	const session = await getScanSession()
	if (!session) redirect('/scan/login')
	return session
}

export async function startScanSession(config: ScanConfig): Promise<void> {
	const cookieStore = await cookies()
	cookieStore.set(SCAN_SESSION_COOKIE, createSessionToken(config, Date.now()), {
		httpOnly: true,
		// Off for next dev over plain http
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'strict',
		// Sent to the scanner only, never with the public site's requests
		path: '/scan',
		maxAge: SCAN_SESSION_HOURS * 60 * 60,
	})
}

export async function endScanSession(): Promise<void> {
	const cookieStore = await cookies()
	cookieStore.delete({ name: SCAN_SESSION_COOKIE, path: '/scan' })
}
