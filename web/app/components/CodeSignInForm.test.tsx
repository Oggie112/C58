import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CodeSignInForm from './CodeSignInForm'

const signIn = jest.fn()

function submitCode(code: string) {
	fireEvent.change(screen.getByLabelText('Staff code'), { target: { value: code } })
	fireEvent.click(screen.getByRole('button', { name: 'Sign in →' }))
}

describe('CodeSignInForm', () => {
	beforeEach(() => {
		signIn.mockReset()
	})

	it('puts the cursor back in the field after a wrong code, marked invalid and described by the error', async () => {
		signIn.mockResolvedValue({ status: 'wrong_code', message: "That code isn't right." })
		render(<CodeSignInForm action={signIn} label="Staff code" />)

		submitCode('wrong code entirely')

		expect(await screen.findByRole('alert')).toHaveTextContent("That code isn't right.")
		const field = screen.getByLabelText('Staff code')
		await waitFor(() => expect(field).toHaveFocus())
		expect(field).toHaveAttribute('aria-invalid', 'true')
		expect(field).toHaveAccessibleDescription("That code isn't right.")
	})

	it("leaves focus alone when retyping won't help — a lock-out", async () => {
		signIn.mockResolvedValue({ status: 'limited', message: 'Too many wrong codes. Try again in 10 minutes.' })
		render(<CodeSignInForm action={signIn} label="Staff code" />)

		submitCode('copper lantern harbour')

		expect(await screen.findByRole('alert')).toHaveTextContent('Too many wrong codes')
		const field = screen.getByLabelText('Staff code')
		expect(field).not.toHaveFocus()
		expect(field).toHaveAttribute('aria-invalid', 'false')
	})

	it('labels the field for its area', () => {
		render(<CodeSignInForm action={signIn} label="Admin code" />)
		expect(screen.getByLabelText('Admin code')).toHaveAttribute('type', 'password')
	})
})
