import { act, fireEvent, render, screen } from '@testing-library/react'
import FeedbackFlash from './FeedbackFlash'

describe('FeedbackFlash', () => {
	const vibrate = jest.fn()

	beforeEach(() => {
		jest.useFakeTimers()
		vibrate.mockReset()
		Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it('admits with a short buzz and clears itself for the next scan', () => {
		const onDismiss = jest.fn()
		render(<FeedbackFlash feedback={{ status: 'admitted', tierName: 'VIP' }} onDismiss={onDismiss} />)

		expect(screen.getByRole('status')).toHaveTextContent('Admit')
		expect(screen.getByRole('status')).toHaveTextContent('VIP')
		expect(vibrate).toHaveBeenCalledWith([120])

		act(() => jest.advanceTimersByTime(1499))
		expect(onDismiss).not.toHaveBeenCalled()
		act(() => jest.advanceTimersByTime(1))
		expect(onDismiss).toHaveBeenCalledTimes(1)
	})

	it('holds a refusal until tapped, with focus on it', () => {
		const onDismiss = jest.fn()
		render(<FeedbackFlash feedback={{ status: 'cancelled' }} onDismiss={onDismiss} />)

		const alert = screen.getByRole('alert')
		expect(alert).toHaveTextContent('Cancelled')
		expect(vibrate).toHaveBeenCalledWith([300, 100, 300, 100, 300])

		act(() => jest.advanceTimersByTime(60_000))
		expect(onDismiss).not.toHaveBeenCalled()

		const button = screen.getByRole('button')
		expect(button).toHaveFocus()
		fireEvent.click(button)
		expect(onDismiss).toHaveBeenCalledTimes(1)
	})

	it("doesn't break on phones that can't vibrate (iPhone)", () => {
		Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
		render(<FeedbackFlash feedback={{ status: 'unknown' }} onDismiss={() => {}} />)
		expect(screen.getByRole('alert')).toHaveTextContent('Not a C58 ticket')
	})
})
