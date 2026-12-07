import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { scanTicket } from './actions'
import DoorScanner from './DoorScanner'
import { useQrScanner } from './useQrScanner'

jest.mock('./actions', () => ({
	scanTicket: jest.fn(),
	signOut: jest.fn(),
	searchTickets: jest.fn(),
	admitSelected: jest.fn(),
}))
// jsdom has no camera: the hook is replaced, and the tests feed it codes
jest.mock('./useQrScanner', () => ({ useQrScanner: jest.fn() }))

const EVENT = { eventDetailsId: 'details-tonight', title: 'Saturday Session', date: '2026-12-05' }
const CODE = 'C58-0123456789ABCDEF'

function cameraReads(code: string) {
	const [, onCode] = jest.mocked(useQrScanner).mock.lastCall!
	act(() => onCode(code))
}

describe('DoorScanner', () => {
	beforeEach(() => {
		jest.mocked(useQrScanner).mockReset().mockReturnValue('scanning')
		jest.mocked(scanTicket).mockReset()
		Object.defineProperty(navigator, 'vibrate', { value: jest.fn(), configurable: true })
	})

	it("scans a QR for tonight's event and counts the admission", async () => {
		jest.mocked(scanTicket).mockResolvedValue({ status: 'admitted', tierName: 'VIP' })
		render(<DoorScanner event={EVENT} />)

		cameraReads(` ${CODE.toLowerCase()} `)

		// The flash is a status region; the email search's (empty) one is too
		expect(await screen.findByText('Admit')).toBeInTheDocument()
		expect(screen.getByText('VIP')).toBeInTheDocument()
		expect(scanTicket).toHaveBeenCalledWith({ eventDetailsId: 'details-tonight', code: CODE })
		expect(screen.getByText('1')).toBeInTheDocument()
	})

	it('reads a QR held in front of the camera once, not again and again', async () => {
		jest.mocked(scanTicket).mockResolvedValue({ status: 'cancelled' })
		render(<DoorScanner event={EVENT} />)

		cameraReads(CODE)
		fireEvent.click(await screen.findByRole('button', { name: /Tap to continue/ }))
		cameraReads(CODE)

		expect(scanTicket).toHaveBeenCalledTimes(1)
	})

	it('pauses the camera while a result is showing', async () => {
		jest.mocked(scanTicket).mockResolvedValue({ status: 'cancelled' })
		render(<DoorScanner event={EVENT} />)
		expect(jest.mocked(useQrScanner).mock.lastCall![2]).toBe(false)

		cameraReads(CODE)
		await screen.findByRole('alert')

		expect(jest.mocked(useQrScanner).mock.lastCall![2]).toBe(true)
	})

	it('checks a typed code too', async () => {
		jest.mocked(scanTicket).mockResolvedValue({ status: 'unknown' })
		render(<DoorScanner event={EVENT} />)

		fireEvent.change(screen.getByLabelText('Ticket code'), { target: { value: 'c58-nope' } })
		fireEvent.click(screen.getByRole('button', { name: 'Check' }))

		expect(await screen.findByRole('alert')).toHaveTextContent('Not a C58 ticket')
		expect(scanTicket).toHaveBeenCalledWith({ eventDetailsId: 'details-tonight', code: 'c58-nope' })
		await waitFor(() => expect(screen.getByLabelText('Ticket code')).toHaveValue(''))
	})

	it('says no connection when the request fails — never admit', async () => {
		jest.mocked(scanTicket).mockRejectedValue(new TypeError('Failed to fetch'))
		render(<DoorScanner event={EVENT} />)

		cameraReads(CODE)

		expect(await screen.findByRole('alert')).toHaveTextContent('No connection')
		expect(screen.getByText('0')).toBeInTheDocument()
	})

	it('explains a blocked camera and points to the other ways in', () => {
		jest.mocked(useQrScanner).mockReturnValue('denied')
		render(<DoorScanner event={EVENT} />)

		expect(screen.getByText(/Camera blocked/)).toBeInTheDocument()
		expect(screen.getByLabelText('Email the tickets were bought with')).toBeInTheDocument()
	})
})
