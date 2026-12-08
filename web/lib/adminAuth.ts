import { endSession, requireSession } from './sessionAuth'
import { ADMIN_SESSION, type Session } from './sessionToken'

// The admin area's session (10API.4): see sessionAuth.ts and ADMIN_SESSION.
// Every /admin page and server action calls requireAdminSession() first.

export function requireAdminSession(): Promise<Session> {
	return requireSession(ADMIN_SESSION)
}

export function endAdminSession(): Promise<void> {
	return endSession(ADMIN_SESSION)
}
