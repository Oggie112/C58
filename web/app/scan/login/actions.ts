'use server'

import { redirect } from 'next/navigation'
import { clientIp } from '@/lib/clientIp'
import { isScanLoginLimited, recordFailedScanLogin } from '@/lib/rateLimit'
import { scanConfig, startScanSession } from '@/lib/scanAuth'
import { isStaffCode } from '@/lib/scanSession'

export interface SignInState {
	status: 'idle' | 'wrong_code' | 'limited' | 'not_configured'
	message?: string
}

// Door-scanner sign-in (9API.2): the shared staff code in, a signed session
// cookie out. Ten wrong codes per IP in 10 minutes locks that IP out.
export async function signIn(_prevState: SignInState, formData: FormData): Promise<SignInState> {
	const config = scanConfig()
	if (!config) {
		console.error('Door scanner sign-in refused: SCAN_STAFF_CODE or SCAN_SESSION_SECRET is missing or too short')
		return { status: 'not_configured', message: "The scanner isn't set up yet." }
	}

	// Checked before the code, so a locked-out IP learns nothing more, even
	// from a correct guess
	const ip = await clientIp()
	if (await isScanLoginLimited(ip)) {
		// Never the IP itself
		console.warn('Door scanner sign-in: too many wrong codes from one address')
		return { status: 'limited', message: 'Too many wrong codes. Try again in 10 minutes.' }
	}

	const attempt = formData.get('code')
	if (typeof attempt !== 'string' || !isStaffCode(attempt, config)) {
		await recordFailedScanLogin(ip)
		return { status: 'wrong_code', message: "That code isn't right." }
	}

	await startScanSession(config)
	redirect('/scan')
}
