import { randomUUID } from 'node:crypto'
import type { RefundResult } from './refundOrder'
import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'

jest.mock('./refundOrder', () => ({
	...jest.requireActual('./refundOrder'),
	refundOrder: jest.fn(),
}))

describe('retryHeldRefunds', () => {
	let db: TestDatabase
	let retryHeldRefunds: typeof import('./retryHeldRefunds').retryHeldRefunds
	let HELD_REFUND_BATCH_SIZE: number
	let refundOrder: jest.MockedFunction<(orderId: string) => Promise<RefundResult>>

	beforeAll(async () => {
		db = await startTestDatabase()
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		;({ retryHeldRefunds, HELD_REFUND_BATCH_SIZE } = await import('./retryHeldRefunds'))
		refundOrder = (await import('./refundOrder')).refundOrder as typeof refundOrder
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	beforeEach(async () => {
		await db.sql`delete from orders`
		refundOrder.mockReset().mockResolvedValue({ status: 'refunded', amountPence: 1000 })
		jest.spyOn(console, 'error').mockImplementation(() => {})
	})

	afterEach(() => {
		jest.restoreAllMocks()
	})

	async function insertOrder(options: { status?: string; startedMinutesAgo?: number | null } = {}) {
		const { status = 'refunding', startedMinutesAgo = 10 } = options
		const [order] = await db.sql<{ id: string }[]>`
			insert into orders (event_id, provider, provider_session_id, email, amount_total, status, refund_started_at)
			values ('held-refund-test-event', 'sumup', ${randomUUID()}, 'buyer@example.com', 1000, ${status},
				${startedMinutesAgo === null ? null : db.sql`now() - make_interval(mins => ${startedMinutesAgo})`})
			returning id
		`
		return order.id
	}

	it('retries only refunds held past the wait, oldest first — never paid orders, never a claim still running', async () => {
		const older = await insertOrder({ startedMinutesAgo: 60 })
		const newer = await insertOrder({ startedMinutesAgo: 10 })
		await insertOrder({ startedMinutesAgo: 1 })
		await insertOrder({ status: 'paid', startedMinutesAgo: null })
		await insertOrder({ status: 'refunded', startedMinutesAgo: 60 })

		const summary = await retryHeldRefunds()

		expect(refundOrder.mock.calls.map(([id]) => id)).toEqual([older, newer])
		expect(summary).toEqual({ found: 2, refunded: 2, failed: 0, other: 0, stoppedEarly: false })
	})

	it('counts SumUp still unclear as failed, and anything else as other', async () => {
		await insertOrder({ startedMinutesAgo: 30 })
		await insertOrder({ startedMinutesAgo: 20 })
		await insertOrder({ startedMinutesAgo: 10 })
		refundOrder
			.mockResolvedValueOnce({ status: 'provider_unavailable' })
			.mockResolvedValueOnce({ status: 'payment_mismatch' })
			.mockResolvedValueOnce({ status: 'refunded', amountPence: 1000 })

		expect(await retryHeldRefunds()).toEqual({ found: 3, refunded: 1, failed: 1, other: 1, stoppedEarly: false })
	})

	it('stops after three unclear answers in a row (SumUp down), counting a thrown error as one', async () => {
		for (let i = 0; i < 5; i++) await insertOrder({ startedMinutesAgo: 10 + i })
		refundOrder
			.mockResolvedValueOnce({ status: 'provider_unavailable' })
			.mockRejectedValueOnce(new Error('connection reset'))
			.mockResolvedValueOnce({ status: 'provider_unavailable' })

		const summary = await retryHeldRefunds()

		expect(refundOrder).toHaveBeenCalledTimes(3)
		expect(summary).toEqual({ found: 5, refunded: 0, failed: 3, other: 0, stoppedEarly: true })
	})

	it('takes at most one batch a run, leaving the rest for the next', async () => {
		for (let i = 0; i < HELD_REFUND_BATCH_SIZE + 2; i++) await insertOrder({ startedMinutesAgo: 10 + i })

		expect((await retryHeldRefunds()).found).toBe(HELD_REFUND_BATCH_SIZE)
	})
})
