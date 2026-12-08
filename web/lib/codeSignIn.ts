import { redirect } from 'next/navigation'
import { clientIp } from './clientIp'
import { isSignInLimited, recordFailedSignIn } from './rateLimit'
import { sessionConfig, startSession } from './sessionAuth'
import { isSessionCode, type SessionKind } from './sessionToken'

// Staff sign-in for any area (door, admin): the area's shared code in, a
// signed session cookie out. Ten wrong codes per IP in 10 minutes locks
// that IP out of that area. Each area's actions.ts wraps this in its own
// server action.

export interface SignInState {
	status: 'idle' | 'wrong_code' | 'limited' | 'not_configured'
	message?: string
}

export async function signInWithCode(kind: SessionKind, formData: FormData): Promise<SignInState> {
	const config = sessionConfig(kind)
	if (!config) {
		console.error(`${kind.name} sign-in refused: ${kind.codeEnv} or ${kind.secretEnv} is missing or too short`)
		return { status: 'not_configured', message: `${kind.name} isn't set up yet.` }
	}

	// Checked before the code, so a locked-out IP learns nothing more, even
	// from a correct guess
	const ip = await clientIp()
	if (await isSignInLimited(kind, ip)) {
		// Never the IP itself
		console.warn(`${kind.name} sign-in: too many wrong codes from one address`)
		return { status: 'limited', message: 'Too many wrong codes. Try again in 10 minutes.' }
	}

	const attempt = formData.get('code')
	if (typeof attempt !== 'string' || !isSessionCode(attempt, config)) {
		await recordFailedSignIn(kind, ip)
		return { status: 'wrong_code', message: "That code isn't right." }
	}

	await startSession(kind, config)
	redirect(kind.path)
}
