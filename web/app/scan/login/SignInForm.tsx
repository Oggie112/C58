'use client'

import { useActionState, useEffect, useRef } from 'react'
import { signIn, type SignInState } from './actions'

const initialState: SignInState = { status: 'idle' }

export default function SignInForm() {
	const [state, formAction, isPending] = useActionState(signIn, initialState)
	const codeInput = useRef<HTMLInputElement>(null)

	// Wrong code: React has already cleared the field, so put the cursor
	// back in it. The alert is announced and linked by aria-describedby.
	// Each attempt returns a new state object, so this runs every time.
	useEffect(() => {
		if (state.status === 'wrong_code') codeInput.current?.focus()
	}, [state])

	return (
		<form action={formAction}>
			<div className="mb-8">
				<label
					htmlFor="staff-code"
					className="block font-body text-label text-c58-subtle uppercase tracking-[0.15em] mb-2"
				>
					Staff code
				</label>
				<input
					ref={codeInput}
					id="staff-code"
					name="code"
					type="password"
					required
					// A shared code that changes when staff do: don't offer to save it
					autoComplete="off"
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					aria-invalid={state.status === 'wrong_code'}
					aria-describedby={state.message ? 'staff-code-error' : undefined}
					className="w-full bg-transparent border border-c58-border text-c58-white px-4 py-3 font-body text-body focus:border-c58-ice-border focus:outline-none transition-colors duration-200"
				/>
			</div>

			{state.message && (
				<p id="staff-code-error" className="font-body text-body text-c58-subtle mb-4" role="alert">
					{state.message}
				</p>
			)}

			<button
				type="submit"
				disabled={isPending}
				className="font-body text-label uppercase tracking-[0.15em] bg-c58-ice text-c58-black px-8 py-3.5 inline-block disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white active:scale-[0.97] active:duration-150 active:[transition-timing-function:cubic-bezier(0.25,0.46,0.45,0.94)] transition-[background-color,transform] duration-200"
			>
				{isPending ? 'Signing in…' : 'Sign in →'}
			</button>
		</form>
	)
}
