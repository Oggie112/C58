import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
	createSessionToken,
	sessionConfigFrom,
	verifySessionToken,
	type Session,
	type SessionConfig,
	type SessionKind,
} from './sessionToken'

// The request side of sessionToken.ts. Every page and server action in a
// staff area calls requireSession() itself: a layout's check doesn't cover
// server actions, which can be called directly.

// null when the area's code or secret is missing or too short: sign-in is
// refused and no session is valid, so the area is closed
export function sessionConfig(kind: SessionKind): SessionConfig | null {
	return sessionConfigFrom(kind, process.env)
}

// Reads the cookie before anything else, even when the area isn't
// configured: that's what makes a page calling this render per request.
// Returning early without it let the build prerender /scan as a permanent
// redirect to sign-in. The clock is read after cookies() too, so only ever
// at request time.
export async function getSession(kind: SessionKind): Promise<Session | null> {
	const token = (await cookies()).get(kind.cookie)?.value
	const config = sessionConfig(kind)
	if (!config) return null
	return verifySessionToken(kind, token, config, Date.now())
}

export async function requireSession(kind: SessionKind): Promise<Session> {
	const session = await getSession(kind)
	if (!session) redirect(kind.loginPath)
	return session
}

export async function startSession(kind: SessionKind, config: SessionConfig): Promise<void> {
	const cookieStore = await cookies()
	cookieStore.set(kind.cookie, createSessionToken(kind, config, Date.now()), {
		httpOnly: true,
		// Off for next dev over plain http
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'strict',
		// Sent to its own area only, never with the public site's requests
		path: kind.path,
		maxAge: kind.hours * 60 * 60,
	})
}

export async function endSession(kind: SessionKind): Promise<void> {
	const cookieStore = await cookies()
	cookieStore.delete({ name: kind.cookie, path: kind.path })
}
