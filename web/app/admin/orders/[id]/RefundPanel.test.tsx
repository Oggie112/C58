import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { refund } from '../actions'
import type { RefundAvailability } from '@/lib/refundAvailability'
import RefundPanel from './RefundPanel'

jest.mock('../actions', () => ({ refund: jest.fn() }))
const refreshMock = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }))

const ORDER_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

function renderPanel(availability: RefundAvailability<string> ={ state: 'available' }) {
	return render(<RefundPanel orderId={ORDER_ID} amountPence={5000} availability={availability} />)
}

describe('RefundPanel', () => {
	beforeEach(() => {
		jest.mocked(refund).mockReset()
		refreshMock.mockReset()
	})

	it('asks for confirmation, stating the amount and what happens, before refunding', () => {
		renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))

		expect(refund).not.toHaveBeenCalled()
		const heading = screen.getByRole('heading', { name: 'Refund £50.00 to the card that paid?' })
		expect(heading).toHaveFocus()
		expect(screen.getByText('Every ticket on this order is cancelled and won’t get in.')).toBeInTheDocument()
		expect(screen.getByText('The buyer is emailed.')).toBeInTheDocument()
		expect(screen.getByText('This can’t be undone.')).toBeInTheDocument()
	})

	it('refunds by order id only, then says so and re-reads the page', async () => {
		jest.mocked(refund).mockResolvedValue({ status: 'refunded', amountPence: 5000 })
		renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))

		expect(await screen.findByRole('status')).toHaveTextContent('Refunded £50.00.')
		expect(refund).toHaveBeenCalledWith({ orderId: ORDER_ID })
		expect(refreshMock).toHaveBeenCalled()
	})

	it('disables both buttons while the refund runs', async () => {
		let finish: (value: Awaited<ReturnType<typeof refund>>) => void = () => {}
		jest.mocked(refund).mockReturnValue(new Promise((resolve) => (finish = resolve)))
		renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))

		expect(screen.getByRole('button', { name: 'Refunding…' })).toBeDisabled()
		expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
		finish({ status: 'refunded', amountPence: 5000 })
		await waitFor(() => expect(screen.queryByRole('button', { name: 'Refunding…' })).not.toBeInTheDocument())
	})

	it('cancel closes the confirmation and puts focus back on the button', async () => {
		renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		const open = screen.getByRole('button', { name: 'Refund £50.00' })
		await waitFor(() => expect(open).toHaveFocus())
		expect(refund).not.toHaveBeenCalled()
	})

	it('announces a failure as an alert', async () => {
		jest.mocked(refund).mockResolvedValue({ status: 'provider_unavailable' })
		renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))

		expect(await screen.findByRole('alert')).toHaveTextContent("SumUp didn't confirm the refund.")
	})

	it('keeps its message when the page refreshes into a new state', async () => {
		jest.mocked(refund).mockResolvedValue({ status: 'refunded', amountPence: 5000 })
		const { rerender } = renderPanel()

		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		fireEvent.click(screen.getByRole('button', { name: 'Refund £50.00' }))
		await screen.findByRole('status')

		rerender(
			<RefundPanel
				orderId={ORDER_ID}
				amountPence={5000}
				availability={{ state: 'refunded', refundedAt: '14 Dec, 8:00 pm', emailSentAt: null }}
			/>,
		)

		expect(screen.getByRole('status')).toHaveTextContent('Refunded £50.00.')
		expect(screen.getByText('Refunded on 14 Dec, 8:00 pm. The tickets are cancelled.')).toBeInTheDocument()
		expect(screen.queryByRole('button', { name: 'Refund £50.00' })).not.toBeInTheDocument()
	})

	it('says whether the buyer has been emailed about the refund', () => {
		const { unmount } = renderPanel({ state: 'refunded', refundedAt: '14 Dec, 8:00 pm', emailSentAt: '14 Dec, 8:01 pm' })
		expect(screen.getByText('Buyer emailed on 14 Dec, 8:01 pm.')).toBeInTheDocument()
		unmount()

		renderPanel({ state: 'refunded', refundedAt: '14 Dec, 8:00 pm', emailSentAt: null })
		expect(screen.getByText('The buyer’s email hasn’t gone yet.', { exact: false })).toBeInTheDocument()
	})

	it('offers Try again for a held refund, saying SumUp is checked first', () => {
		renderPanel({ state: 'held' })

		fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

		expect(screen.getByRole('heading', { name: 'Try the £50.00 refund again?' })).toBeInTheDocument()
		expect(screen.getByText('SumUp is checked first, so the money can’t go back twice.')).toBeInTheDocument()
	})

	it.each([
		['ticket_used', 'A ticket on this order has been used'],
		['in_progress', 'A refund is under way.'],
	] as const)('offers no button when %s', (state, text) => {
		renderPanel({ state })

		expect(screen.getByText(text, { exact: false })).toBeInTheDocument()
		expect(screen.queryByRole('button')).not.toBeInTheDocument()
	})
})
