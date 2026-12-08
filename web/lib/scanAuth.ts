import { endSession, requireSession } from './sessionAuth'
import { DOOR_SESSION, type Session } from './sessionToken'

// The door scanner's session (9API.2): see sessionAuth.ts and DOOR_SESSION

export function requireScanSession(): Promise<Session> {
	return requireSession(DOOR_SESSION)
}

export function endScanSession(): Promise<void> {
	return endSession(DOOR_SESSION)
}
