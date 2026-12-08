'use server'

import { signInWithCode, type SignInState } from '@/lib/codeSignIn'
import { ADMIN_SESSION } from '@/lib/sessionToken'

// Admin sign-in (10API.4): the shared admin code, see codeSignIn.ts
export async function signIn(_prevState: SignInState, formData: FormData): Promise<SignInState> {
	return signInWithCode(ADMIN_SESSION, formData)
}
