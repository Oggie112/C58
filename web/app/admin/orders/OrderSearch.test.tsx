import { fireEvent, render, screen } from '@testing-library/react'
import { searchOrders, type AdminOrderListItem } from './actions'
import OrderSearch from './OrderSearch'

jest.mock('./actions', () => ({ searchOrders: jest.fn() }))

function item(overrides: Partial<AdminOrderListItem> = {}): AdminOrderListItem {
	return {
		id: '0f8fad5b-d9cb-469f-a165-70867728950e',
		eventId: 'details-a',
		status: 'paid',
		amountTotal: 5000,
		ticketCount: 2,
		createdAt: new Date('2026-12-01T12:00:00Z'),
		eventTitle: 'Winter Night',
		eventDate: '2026-12-21',
		...overrides,
	}
}

function search(query: string) {
	fireEvent.change(screen.getByLabelText('Email or ticket code'), { target: { value: query } })
	fireEvent.click(screen.getByRole('button', { name: 'Find' }))
}

describe('OrderSearch', () => {
	beforeEach(() => {
		jest.mocked(searchOrders).mockReset()
	})

	it('lists each order with its event, tickets, amount and status, linking to the order', async () => {
		jest.mocked(searchOrders).mockResolvedValue({
			status: 'found',
			orders: [item(), item({ id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', status: 'refunded', ticketCount: 1 })],
		})
		render(<OrderSearch />)

		search('sam@example.com')

		const links = await screen.findAllByRole('link')
		expect(links[0]).toHaveAttribute('href', '/admin/orders/0f8fad5b-d9cb-469f-a165-70867728950e')
		expect(links[0]).toHaveTextContent('Winter Night')
		expect(links[0]).toHaveTextContent('21 December 2026 · 2 tickets · £50.00')
		expect(links[0]).toHaveTextContent('Paid')
		expect(links[1]).toHaveTextContent('1 ticket')
		expect(links[1]).toHaveTextContent('Refunded')
		expect(searchOrders).toHaveBeenCalledWith({ query: 'sam@example.com' })
	})

	it('says when nothing matched', async () => {
		jest.mocked(searchOrders).mockResolvedValue({ status: 'found', orders: [] })
		render(<OrderSearch />)

		search('sam@example.com')

		expect(await screen.findByText(/No orders found/)).toBeInTheDocument()
	})

	it('explains what it accepts when the input is neither an email nor a code', async () => {
		jest.mocked(searchOrders).mockResolvedValue({ status: 'invalid' })
		render(<OrderSearch />)

		search('sam')

		expect(await screen.findByText(/full email address .* or a ticket code/)).toBeInTheDocument()
	})

	it('says so when the search fails to reach the server', async () => {
		jest.mocked(searchOrders).mockRejectedValue(new Error('offline'))
		render(<OrderSearch />)

		search('sam@example.com')

		expect(await screen.findByText(/Couldn’t search just now/)).toBeInTheDocument()
	})
})
