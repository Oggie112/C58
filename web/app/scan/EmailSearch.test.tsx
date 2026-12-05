import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { DoorTicket } from '@/lib/findTicketsByEmail'
import { admitSelected, searchTickets } from './actions'
import EmailSearch from './EmailSearch'

jest.mock('./actions', () => ({ searchTickets: jest.fn(), admitSelected: jest.fn() }))

const EVENT = 'details-tonight'

const ticket = (id: string, overrides: Partial<DoorTicket> = {}): DoorTicket => ({
	id,
	code: `C58-00000000000000${id.padStart(2, '0')}`,
	tierName: 'General Admission',
	status: 'valid',
	scannedAt: null,
	...overrides,
})

function search(email = 'sam@example.com') {
	fireEvent.change(screen.getByLabelText('Email the tickets were bought with'), { target: { value: email } })
	fireEvent.click(screen.getByRole('button', { name: 'Find' }))
}

describe('EmailSearch', () => {
	const onAdmitted = jest.fn()
	const onOffline = jest.fn()

	beforeEach(() => {
		jest.mocked(searchTickets).mockReset()
		jest.mocked(admitSelected).mockReset()
		onAdmitted.mockReset()
		onOffline.mockReset()
	})

	function renderSearch() {
		render(<EmailSearch eventDetailsId={EVENT} onAdmitted={onAdmitted} onOffline={onOffline} />)
	}

	it('ticks every valid ticket, and shows used and cancelled ones greyed out', async () => {
		jest.mocked(searchTickets).mockResolvedValue({
			status: 'found',
			tickets: [
				ticket('1'),
				ticket('2'),
				ticket('3', { status: 'used', scannedAt: new Date('2026-12-05T21:04:00Z') }),
				ticket('4', { status: 'voided' }),
			],
		})
		renderSearch()
		search()

		const boxes = await screen.findAllByRole('checkbox')
		expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([true, true, false, false])
		expect(boxes.map((box) => (box as HTMLInputElement).disabled)).toEqual([false, false, true, true])
		expect(screen.getByText(/Used 5 Dec, 9:04 pm/)).toBeInTheDocument()
		expect(screen.getByText(/Cancelled/)).toBeInTheDocument()
		expect(screen.getByRole('button', { name: 'Admit 2' })).toBeEnabled()
		expect(searchTickets).toHaveBeenCalledWith({ eventDetailsId: EVENT, email: 'sam@example.com' })
	})

	it('admits only those still ticked, reports the count, and clears for the next guest', async () => {
		jest.mocked(searchTickets).mockResolvedValue({ status: 'found', tickets: [ticket('1'), ticket('2'), ticket('3')] })
		jest.mocked(admitSelected).mockResolvedValue({
			status: 'done',
			admittedCount: 2,
			notAdmittedCount: 0,
			tickets: [ticket('1', { status: 'used', scannedAt: new Date() }), ticket('2'), ticket('3', { status: 'used', scannedAt: new Date() })],
		})
		renderSearch()
		search()

		const boxes = await screen.findAllByRole('checkbox')
		fireEvent.click(boxes[1])
		fireEvent.click(screen.getByRole('button', { name: 'Admit 2' }))

		await waitFor(() => expect(onAdmitted).toHaveBeenCalledWith(2))
		expect(admitSelected).toHaveBeenCalledWith({ eventDetailsId: EVENT, email: 'sam@example.com', ticketIds: ['1', '3'] })
		// The next guest doesn't inherit this buyer's list; the one left out
		// is a fresh search away
		expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
		expect(screen.getByLabelText('Email the tickets were bought with')).toHaveValue('')
	})

	it('keeps the list up when some were scanned elsewhere meanwhile', async () => {
		jest.mocked(searchTickets).mockResolvedValue({ status: 'found', tickets: [ticket('1'), ticket('2')] })
		jest.mocked(admitSelected).mockResolvedValue({
			status: 'done',
			admittedCount: 1,
			notAdmittedCount: 1,
			tickets: [
				ticket('1', { status: 'used', scannedAt: new Date('2026-12-05T21:04:00Z') }),
				ticket('2', { status: 'used', scannedAt: new Date('2026-12-05T21:03:00Z') }),
			],
		})
		renderSearch()
		search()

		fireEvent.click(await screen.findByRole('button', { name: 'Admit 2' }))

		expect(await screen.findByText(/1 couldn’t be admitted/)).toBeInTheDocument()
		expect(onAdmitted).toHaveBeenCalledWith(1)
		expect(screen.getAllByRole('checkbox')).toHaveLength(2)
		expect(screen.getByLabelText('Email the tickets were bought with')).toHaveValue('sam@example.com')
	})

	it('says plainly when the address has no tickets for this event', async () => {
		jest.mocked(searchTickets).mockResolvedValue({ status: 'found', tickets: [] })
		renderSearch()
		search('nobody@example.com')

		expect(await screen.findByText(/No tickets for that address at this event/)).toBeInTheDocument()
		expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
	})

	it('hands a failed request to the scanner as no connection', async () => {
		jest.mocked(searchTickets).mockRejectedValue(new TypeError('Failed to fetch'))
		renderSearch()
		search()

		await waitFor(() => expect(onOffline).toHaveBeenCalled())
	})
})
