import { randomUUID } from 'node:crypto'
import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'
import { randomTicketCode } from '@/tests/helpers/seedOrder'
import type * as SumUp from './sumup'

jest.mock('./sumup', () => ({
	getCheckoutTransaction: jest.fn(),
	getRefundedPence: jest.fn(),
	refundTransaction: jest.fn(),
}))

// Against a real database: "money back and valid tickets never together"
// rests on conditional UPDATEs and a transaction, which only Postgres shows.
// SumUp is mocked, with the behaviour the sandbox showed on 2026-12-09.
describe('refundOrder', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']
	let refundOrder: typeof import('./refundOrder').refundOrder
	let getCheckoutTransaction: jest.MockedFunction<typeof SumUp.getCheckoutTransaction>
	let getRefundedPence: jest.MockedFunction<typeof SumUp.getRefundedPence>
	let refundTransaction: jest.MockedFunction<typeof SumUp.refundTransaction>

	const EVENT = 'refund-test-event'
	const AMOUNT = 5000

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		;({ refundOrder } = await import('./refundOrder'))
		const sumup = await import('./sumup')
		getCheckoutTransaction = sumup.getCheckoutTransaction as typeof getCheckoutTransaction
		getRefundedPence = sumup.getRefundedPence as typeof getRefundedPence
		refundTransaction = sumup.refundTransaction as typeof refundTransaction

		await sql`insert into tiers (event_id, tier_key, capacity, reserved) values (${EVENT}, 'ga', 100, 0), (${EVENT}, 'vip', 100, 0)`
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	beforeEach(async () => {
		jest.spyOn(console, 'info').mockImplementation(() => {})
		jest.spyOn(console, 'error').mockImplementation(() => {})
		getCheckoutTransaction.mockReset().mockResolvedValue({ id: 'txn-1', amountPence: AMOUNT })
		getRefundedPence.mockReset().mockResolvedValue(0)
		refundTransaction.mockReset().mockResolvedValue('accepted')
		await sql`update tiers set reserved = 0 where event_id = ${EVENT}`
	})

	afterEach(() => {
		jest.restoreAllMocks()
	})

	// A paid order: `ga` x2 and `vip` x1, three tickets, stock held to match
	async function seedPaidOrder(options: { status?: string; usedTickets?: number; refundStartedMinutesAgo?: number } = {}) {
		const { status = 'paid', usedTickets = 0, refundStartedMinutesAgo } = options
		const [order] = await sql<{ id: string }[]>`
			insert into orders (event_id, provider, provider_session_id, email, amount_total, status, refund_started_at)
			values (${EVENT}, 'sumup', ${randomUUID()}, 'buyer@example.com', ${AMOUNT}, ${status},
				${refundStartedMinutesAgo === undefined ? null : new Date(Date.now() - refundStartedMinutesAgo * 60_000)})
			returning id
		`
		const items = await sql<{ id: string; quantity: number }[]>`
			insert into order_items (order_id, tier_key, tier_name, unit_price, quantity)
			values (${order.id}, 'ga', 'General Admission', 1500, 2), (${order.id}, 'vip', 'VIP', 2000, 1)
			returning id, quantity
		`
		let used = usedTickets
		for (const item of items) {
			for (let i = 0; i < item.quantity; i++) {
				const ticketStatus = used-- > 0 ? 'used' : 'valid'
				await sql`
					insert into tickets (order_item_id, ticket_code, status, scanned_at)
					values (${item.id}, ${randomTicketCode()}, ${ticketStatus}, ${ticketStatus === 'used' ? new Date() : null})
				`
			}
		}
		await sql`update tiers set reserved = reserved + 2 where event_id = ${EVENT} and tier_key = 'ga'`
		await sql`update tiers set reserved = reserved + 1 where event_id = ${EVENT} and tier_key = 'vip'`
		return order.id
	}

	async function orderState(orderId: string) {
		const [order] = await sql<{ status: string; refunded_at: Date | null; refund_started_at: Date | null }[]>`
			select status, refunded_at, refund_started_at from orders where id = ${orderId}
		`
		const tickets = await sql<{ status: string }[]>`
			select t.status from tickets t join order_items oi on oi.id = t.order_item_id
			where oi.order_id = ${orderId} order by t.status
		`
		const tiers = await sql<{ tier_key: string; reserved: number }[]>`
			select tier_key, reserved from tiers where event_id = ${EVENT} order by tier_key
		`
		return {
			...order,
			tickets: tickets.map((ticket) => ticket.status),
			reserved: Object.fromEntries(tiers.map((tier) => [tier.tier_key, tier.reserved])),
		}
	}

	it('refunds the whole order: SumUp, then tickets voided, order refunded, places back on sale', async () => {
		const orderId = await seedPaidOrder()

		expect(await refundOrder(orderId)).toEqual({ status: 'refunded', amountPence: AMOUNT })

		expect(refundTransaction).toHaveBeenCalledTimes(1)
		expect(refundTransaction).toHaveBeenCalledWith('txn-1')
		const state = await orderState(orderId)
		expect(state.status).toBe('refunded')
		expect(state.refunded_at).toBeInstanceOf(Date)
		expect(state.tickets).toEqual(['voided', 'voided', 'voided'])
		expect(state.reserved).toEqual({ ga: 0, vip: 0 })
	})

	it('refuses once a ticket has been used, without calling SumUp', async () => {
		const orderId = await seedPaidOrder({ usedTickets: 1 })

		expect(await refundOrder(orderId)).toEqual({ status: 'ticket_used' })
		expect(getCheckoutTransaction).not.toHaveBeenCalled()
		expect(refundTransaction).not.toHaveBeenCalled()
		expect((await orderState(orderId)).status).toBe('paid')
	})

	it('refunds once when two refunds of the same order start together', async () => {
		const orderId = await seedPaidOrder()
		refundTransaction.mockImplementation(async () => {
			await new Promise((resolve) => setTimeout(resolve, 50))
			return 'accepted'
		})

		const results = await Promise.all([refundOrder(orderId), refundOrder(orderId)])

		// The loser reports the claim as in progress, or — if it reads the order
		// only after the winner finished, as happens under load — as already
		// refunded. Either way SumUp is asked once.
		const statuses = results.map((result) => result.status)
		expect(statuses.filter((status) => status === 'refunded')).toHaveLength(1)
		expect(['in_progress', 'already_refunded']).toContain(statuses.find((status) => status !== 'refunded'))
		expect(refundTransaction).toHaveBeenCalledTimes(1)
		expect((await orderState(orderId)).reserved).toEqual({ ga: 0, vip: 0 })
	})

	it('reports an order already refunded, and one that was never paid or does not exist', async () => {
		const refunded = await seedPaidOrder({ status: 'refunded' })
		const pending = await seedPaidOrder({ status: 'pending' })

		expect(await refundOrder(refunded)).toEqual({ status: 'already_refunded' })
		expect(await refundOrder(pending)).toEqual({ status: 'not_paid' })
		expect(await refundOrder(randomUUID())).toEqual({ status: 'not_found' })
		expect(refundTransaction).not.toHaveBeenCalled()
	})

	it('puts the order back to paid when SumUp refuses, with tickets and stock untouched', async () => {
		const orderId = await seedPaidOrder()
		refundTransaction.mockResolvedValue('refused')

		expect(await refundOrder(orderId)).toEqual({ status: 'provider_refused' })

		const state = await orderState(orderId)
		expect(state.status).toBe('paid')
		expect(state.refund_started_at).toBeNull()
		expect(state.tickets).toEqual(['valid', 'valid', 'valid'])
		expect(state.reserved).toEqual({ ga: 2, vip: 1 })
	})

	it("refuses when SumUp's payment isn't this order's amount, and puts it back to paid", async () => {
		const orderId = await seedPaidOrder()
		getCheckoutTransaction.mockResolvedValue({ id: 'txn-1', amountPence: AMOUNT + 1 })

		expect(await refundOrder(orderId)).toEqual({ status: 'payment_mismatch' })
		expect(refundTransaction).not.toHaveBeenCalled()
		expect((await orderState(orderId)).status).toBe('paid')
	})

	it('keeps the order refunding (tickets refused) when the refund request fails unclearly', async () => {
		const orderId = await seedPaidOrder()
		refundTransaction.mockRejectedValue(new Error('SumUp refund failed: 502'))

		expect(await refundOrder(orderId)).toEqual({ status: 'provider_unavailable' })

		const state = await orderState(orderId)
		expect(state.status).toBe('refunding')
		expect(state.tickets).toEqual(['valid', 'valid', 'valid'])
		// A retry straight away is refused: the first attempt may still be running
		expect(await refundOrder(orderId)).toEqual({ status: 'in_progress' })
	})

	it('finishes a stale claim that SumUp did refund, without refunding again', async () => {
		const orderId = await seedPaidOrder({ status: 'refunding', refundStartedMinutesAgo: 5 })
		getRefundedPence.mockResolvedValue(AMOUNT)

		expect(await refundOrder(orderId)).toEqual({ status: 'refunded', amountPence: AMOUNT })
		expect(refundTransaction).not.toHaveBeenCalled()
		expect((await orderState(orderId)).tickets).toEqual(['voided', 'voided', 'voided'])
	})

	it('keeps a stale claim refunding if SumUp cannot be read, rather than reverting to paid', async () => {
		const orderId = await seedPaidOrder({ status: 'refunding', refundStartedMinutesAgo: 5 })
		getCheckoutTransaction.mockRejectedValue(new Error('SumUp checkout lookup failed: 503'))

		expect(await refundOrder(orderId)).toEqual({ status: 'provider_unavailable' })
		expect((await orderState(orderId)).status).toBe('refunding')
	})

	it('finishes on a 409 only once the refund shows on the transaction', async () => {
		const shown = await seedPaidOrder()
		refundTransaction.mockResolvedValue('conflict')
		getRefundedPence.mockResolvedValueOnce(0).mockResolvedValueOnce(AMOUNT)
		expect(await refundOrder(shown)).toEqual({ status: 'refunded', amountPence: AMOUNT })

		const notShown = await seedPaidOrder()
		getRefundedPence.mockResolvedValue(0)
		expect(await refundOrder(notShown)).toEqual({ status: 'provider_unavailable' })
		expect((await orderState(notShown)).status).toBe('refunding')
	})

	it('finishes without refunding again when it was already refunded in SumUp', async () => {
		const orderId = await seedPaidOrder()
		getRefundedPence.mockResolvedValue(AMOUNT)

		expect(await refundOrder(orderId)).toEqual({ status: 'refunded', amountPence: AMOUNT })
		expect(refundTransaction).not.toHaveBeenCalled()
	})

	it('leaves a partly refunded payment alone', async () => {
		const orderId = await seedPaidOrder()
		getRefundedPence.mockResolvedValue(1000)

		expect(await refundOrder(orderId)).toEqual({ status: 'payment_mismatch' })
		expect(refundTransaction).not.toHaveBeenCalled()
		expect((await orderState(orderId)).status).toBe('paid')
	})

	it('accepts refunding as an order status, and still rejects anything not on the list', async () => {
		await expect(seedPaidOrder({ status: 'refunding' })).resolves.toBeDefined()
		await expect(seedPaidOrder({ status: 'cancelled' })).rejects.toThrow('orders_status_check')
	})

	it('logs the order id, amount and outcome, never the email', async () => {
		const orderId = await seedPaidOrder()
		await refundOrder(orderId)

		const logged = JSON.stringify((console.info as jest.Mock).mock.calls)
		expect(logged).toContain(orderId)
		expect(logged).not.toContain('buyer@example.com')
	})
})
