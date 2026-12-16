import { requireAdminSession } from '@/lib/adminAuth'
import { findAdminOrderByCode, findAdminOrdersByEmail, type AdminOrderMatch } from '@/lib/adminOrders'
import { refundOrder } from '@/lib/refundOrder'
import { sendRefundEmail } from '@/lib/sendRefundEmail'
import { getEventByDetailsId } from '@/sanity/fetch'
import { refund, searchOrders } from './actions'

// after() runs its callback once the response has gone; here it's captured
const afterMock = jest.fn()
jest.mock('next/server', () => ({ after: (callback: () => unknown) => afterMock(callback) }))
jest.mock('@/lib/sendRefundEmail', () => ({ sendRefundEmail: jest.fn() }))

jest.mock('@/lib/adminAuth', () => ({ requireAdminSession: jest.fn() }))
jest.mock('@/lib/adminOrders', () => ({ findAdminOrdersByEmail: jest.fn(), findAdminOrderByCode: jest.fn() }))
jest.mock('@/lib/refundOrder', () => ({ refundOrder: jest.fn() }))
jest.mock('@/sanity/fetch', () => ({ getEventByDetailsId: jest.fn() }))
jest.mock('@/sanity/fetchOptions', () => ({ PUBLISHED_FETCH_OPTIONS: { perspective: 'published' } }))

const ORDER_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const CODE = 'C58-0123456789ABCDEF'

function match(overrides: Partial<AdminOrderMatch> = {}): AdminOrderMatch {
	return {
		id: ORDER_ID,
		eventId: 'details-a',
		status: 'paid',
		amountTotal: 5000,
		ticketCount: 2,
		createdAt: new Date('2026-12-01T12:00:00Z'),
		...overrides,
	}
}

describe('admin orders actions', () => {
	beforeEach(() => {
		jest.mocked(requireAdminSession).mockReset().mockResolvedValue({ role: 'admin', expiresAt: Date.now() + 60_000 })
		jest.mocked(findAdminOrdersByEmail).mockReset().mockResolvedValue([])
		jest.mocked(findAdminOrderByCode).mockReset().mockResolvedValue([])
		jest.mocked(refundOrder).mockReset()
		jest.mocked(sendRefundEmail).mockReset()
		afterMock.mockReset()
		jest.mocked(getEventByDetailsId).mockReset().mockResolvedValue(null)
	})

	describe('without a session', () => {
		// requireAdminSession redirects by throwing, as Next's redirect() does
		beforeEach(() => {
			jest.mocked(requireAdminSession).mockRejectedValue(new Error('NEXT_REDIRECT'))
		})

		it.each([
			['searchOrders', () => searchOrders({ query: 'sam@example.com' })],
			['refund', () => refund({ orderId: ORDER_ID })],
		])('%s touches nothing', async (_name, call) => {
			await expect(call()).rejects.toThrow('NEXT_REDIRECT')
			expect(findAdminOrdersByEmail).not.toHaveBeenCalled()
			expect(findAdminOrderByCode).not.toHaveBeenCalled()
			expect(refundOrder).not.toHaveBeenCalled()
		})
	})

	describe('searchOrders', () => {
		it('searches by email when given an address', async () => {
			await searchOrders({ query: ' sam@example.com ' })
			expect(findAdminOrdersByEmail).toHaveBeenCalledWith('sam@example.com')
			expect(findAdminOrderByCode).not.toHaveBeenCalled()
		})

		it('searches by code when given one, typed in lowercase with spaces', async () => {
			await searchOrders({ query: `  ${CODE.toLowerCase()} ` })
			expect(findAdminOrderByCode).toHaveBeenCalledWith(CODE)
			expect(findAdminOrdersByEmail).not.toHaveBeenCalled()
		})

		it('refuses anything else without searching', async () => {
			expect(await searchOrders({ query: 'sam' })).toEqual({ status: 'invalid' })
			expect(await searchOrders({ query: 'x'.repeat(201) })).toEqual({ status: 'invalid' })
			expect(findAdminOrdersByEmail).not.toHaveBeenCalled()
			expect(findAdminOrderByCode).not.toHaveBeenCalled()
		})

		it('names each event from Sanity, looking each one up once, upcoming first', async () => {
			jest.mocked(findAdminOrdersByEmail).mockResolvedValue([
				match({ id: 'past', eventId: 'details-past' }),
				match({ id: 'upcoming', eventId: 'details-upcoming' }),
				match({ id: 'upcoming-2', eventId: 'details-upcoming' }),
			])
			const event = (title: string, date: string) =>
				({ title, date }) as Awaited<ReturnType<typeof getEventByDetailsId>>
			jest.mocked(getEventByDetailsId).mockImplementation(async (id) =>
				id === 'details-past' ? event('Past Night', '2020-01-01') : event('Future Night', '2099-01-01'),
			)

			const result = await searchOrders({ query: 'sam@example.com' })

			expect(getEventByDetailsId).toHaveBeenCalledTimes(2)
			expect(result.status === 'found' && result.orders.map((order) => [order.id, order.eventTitle])).toEqual([
				['upcoming', 'Future Night'],
				['upcoming-2', 'Future Night'],
				['past', 'Past Night'],
			])
		})
	})

	describe('refund', () => {
		it('refunds by order id alone and passes the result through', async () => {
			jest.mocked(refundOrder).mockResolvedValue({ status: 'refunded', amountPence: 5000 })

			expect(await refund({ orderId: ORDER_ID })).toEqual({ status: 'refunded', amountPence: 5000 })
			expect(refundOrder).toHaveBeenCalledWith(ORDER_ID)
		})

		it('emails the buyer after the response, once the refund is done', async () => {
			jest.mocked(refundOrder).mockResolvedValue({ status: 'refunded', amountPence: 5000 })

			await refund({ orderId: ORDER_ID })

			expect(sendRefundEmail).not.toHaveBeenCalled()
			expect(afterMock).toHaveBeenCalledTimes(1)
			await afterMock.mock.calls[0][0]()
			expect(sendRefundEmail).toHaveBeenCalledWith(ORDER_ID)
		})

		it.each(['provider_unavailable', 'provider_refused', 'ticket_used', 'in_progress'] as const)(
			'emails nobody when the result is %s',
			async (status) => {
				jest.mocked(refundOrder).mockResolvedValue({ status })

				await refund({ orderId: ORDER_ID })
				expect(afterMock).not.toHaveBeenCalled()
			},
		)

		it('refuses an id that isn’t a UUID, and ignores anything else sent with it', async () => {
			expect(await refund({ orderId: 'not-a-uuid' })).toEqual({ status: 'invalid' })
			expect(refundOrder).not.toHaveBeenCalled()

			jest.mocked(refundOrder).mockResolvedValue({ status: 'refunded', amountPence: 5000 })
			await refund({ orderId: ORDER_ID, amountPence: 1 } as Parameters<typeof refund>[0])
			expect(refundOrder).toHaveBeenCalledWith(ORDER_ID)
		})
	})
})
