'use server'

import { signInWithCode, type SignInState } from '@/lib/codeSignIn'
import { DOOR_SESSION } from '@/lib/sessionToken'

// Door-scanner sign-in (9API.2): the shared staff code, see codeSignIn.ts
export async function signIn(_prevState: SignInState, formData: FormData): Promise<SignInState> {
	return signInWithCode(DOOR_SESSION, formData)
}
