import type { SendResult, TransactionalEmail } from './brevo'
import { seedOrder, type SeedOrderInput } from '@/tests/helpers/seedOrder'
import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'

jest.mock('./brevo', () => ({ sendTransactionalEmail: jest.fn() }))
jest.mock('@/sanity/fetch', () => ({ getEventByDetailsId: jest.fn() }))
// sanity/fetchOptions imports next-sanity's cookie helper (ESM, request-only)
jest.mock('next-sanity/live', () => ({ resolvePerspectiveFromCookies: jest.fn() }))

// The sender and the hourly sweep over it, against a real database: the
// claim is what stops a buyer being emailed twice.
describe('refund emails', () => {
	let db: TestDatabase
	let sendRefundEmail: typeof import('./sendRefundEmail').sendRefundEmail
	let refundEmailKey: typeof import('./sendRefundEmail').refundEmailKey
	let retryUnsentRefundEmails: typeof import('./retryUnsentRefundEmails').retryUnsentRefundEmails
	let sendTransactionalEmail: jest.MockedFunction<(email: TransactionalEmail) => Promise<SendResult>>
	let getEventByDetailsId: jest.Mock

	const EVENT = 'refund-email-test-event'
	const TOKEN = 'a'.repeat(43)

	beforeAll(async () => {
		process.env.NEXT_PUBLIC_SITE_URL = 'https://www.c58.uk'
		db = await startTestDatabase()
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		;({ sendRefundEmail, refundEmailKey } = await import('./sendRefundEmail'))
		;({ retryUnsentRefundEmails } = await import('./retryUnsentRefundEmails'))
		sendTransactionalEmail = (await import('./brevo')).sendTransactionalEmail as typeof sendTransactionalEmail
		getEventByDetailsId = (await import('@/sanity/fetch')).getEventByDetailsId as jest.Mock
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	beforeEach(async () => {
		await db.sql`delete from tickets`
		await db.sql`delete from order_items`
		await db.sql`delete from orders`
		sendTransactionalEmail.mockReset().mockResolvedValue('sent')
		getEventByDetailsId.mockReset().mockResolvedValue({ title: 'Beach Party', date: '2026-11-20' })
		jest.spyOn(console, 'error').mockImplementation(() => {})
		jest.spyOn(console, 'warn').mockImplementation(() => {})
	})

	afterEach(() => {
		jest.restoreAllMocks()
	})

	async function seed(status: SeedOrderInput['status'] = 'refunded', email = 'buyer@example.com') {
		const [ticket] = await seedOrder(db.sql, { eventId: EVENT, email, status, tickets: [{ status: 'voided' }] })
		const [order] = await db.sql<{ id: string }[]>`
			select oi.order_id as id from tickets t join order_items oi on oi.id = t.order_item_id where t.id = ${ticket.id}
		`
		if (status === 'refunded') await db.sql`update orders set refunded_at = now() where id = ${order.id}`
		return order.id
	}

	async function emailSentAt(orderId: string) {
		const [row] = await db.sql<{ refund_email_sent_at: Date | null }[]>`
			select refund_email_sent_at from orders where id = ${orderId}
		`
		return row.refund_email_sent_at
	}

	it('emails the buyer about their refund and records it', async () => {
		const orderId = await seed()
		await db.sql`update orders set access_token = ${TOKEN} where id = ${orderId}`

		expect(await sendRefundEmail(orderId)).toBe('sent')

		const email = sendTransactionalEmail.mock.calls[0][0]
		expect(email.to).toBe('buyer@example.com')
		expect(email.subject).toBe('Your refund for Beach Party')
		expect(email.text).toContain("We've refunded £10.00")
		expect(email.text).toContain(`https://www.c58.uk/orders/${TOKEN}`)
		expect(email.attachments).toBeUndefined()
		expect(getEventByDetailsId).toHaveBeenCalledWith(EVENT, { perspective: 'published', stega: false })
		expect(await emailSentAt(orderId)).toBeInstanceOf(Date)
	})

	it('still emails an order with no access token, without a link', async () => {
		const orderId = await seed()

		expect(await sendRefundEmail(orderId)).toBe('sent')
		expect(sendTransactionalEmail.mock.calls[0][0].text).not.toContain('/orders/')
	})

	it('sends once when called concurrently — the admin action and hourly job racing', async () => {
		const orderId = await seed()

		const outcomes = await Promise.all(Array.from({ length: 5 }, () => sendRefundEmail(orderId)))

		expect(sendTransactionalEmail).toHaveBeenCalledTimes(1)
		expect(outcomes.filter((outcome) => outcome === 'sent')).toHaveLength(1)
	})

	it.each(['pending', 'paid', 'failed', 'refunding'] as const)('never tells the buyer of a %s order it was refunded', async (status) => {
		const orderId = await seed(status)

		expect(await sendRefundEmail(orderId)).toBe('skipped')
		expect(sendTransactionalEmail).not.toHaveBeenCalled()
		expect(await emailSentAt(orderId)).toBeNull()
	})

	it('releases the claim when Brevo fails, without throwing, and retries with the same key', async () => {
		const orderId = await seed()
		sendTransactionalEmail.mockRejectedValueOnce(new Error('Brevo send failed: 500'))

		expect(await sendRefundEmail(orderId)).toBe('failed')
		expect(await emailSentAt(orderId)).toBeNull()
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining(orderId), expect.any(Error))

		expect(await sendRefundEmail(orderId)).toBe('sent')
		const [first, second] = sendTransactionalEmail.mock.calls.map(([email]) => email.idempotencyKey)
		expect(second).toBe(first)
	})

	it("keeps the claim when Brevo reports a duplicate — that email already went out", async () => {
		const orderId = await seed()
		sendTransactionalEmail.mockResolvedValueOnce('duplicate')

		expect(await sendRefundEmail(orderId)).toBe('sent')
		expect(await emailSentAt(orderId)).toBeInstanceOf(Date)
	})

	describe('refundEmailKey', () => {
		const ORDER_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

		it("is a valid UUID and never the order id, the confirmation's key: Brevo would drop the email", () => {
			expect(refundEmailKey(ORDER_ID)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
			expect(refundEmailKey(ORDER_ID)).not.toBe(ORDER_ID)
		})

		it('is stable for an order and different between orders', () => {
			expect(refundEmailKey(ORDER_ID)).toBe(refundEmailKey(ORDER_ID))
			expect(refundEmailKey(ORDER_ID)).not.toBe(refundEmailKey('7c9e6679-7425-40de-944b-e07fc1f90ae7'))
		})
	})

	describe('retryUnsentRefundEmails', () => {
		it('emails only refunded orders not yet told, oldest refund first, including one just finished', async () => {
			const justFinished = await seed('refunded', 'just-finished@example.com')
			const older = await seed('refunded', 'older@example.com')
			await db.sql`update orders set refunded_at = now() - interval '2 hours' where id = ${older}`
			const told = await seed('refunded', 'told@example.com')
			await db.sql`update orders set refund_email_sent_at = now() where id = ${told}`
			await seed('paid', 'paid@example.com')
			await seed('refunding', 'refunding@example.com')

			const summary = await retryUnsentRefundEmails()

			expect(sendTransactionalEmail.mock.calls.map(([email]) => email.to)).toEqual([
				'older@example.com',
				'just-finished@example.com',
			])
			expect(summary).toEqual({ found: 2, sent: 2, skipped: 0, failed: 0, stoppedEarly: false })
			expect(await emailSentAt(justFinished)).toBeInstanceOf(Date)
		})

		it('stops after three failures in a row, leaving every order unsent for the next run', async () => {
			const ids = []
			for (let i = 0; i < 5; i++) ids.push(await seed())
			sendTransactionalEmail.mockRejectedValue(new Error('quota'))

			expect(await retryUnsentRefundEmails()).toEqual({ found: 5, sent: 0, skipped: 0, failed: 3, stoppedEarly: true })
			for (const id of ids) expect(await emailSentAt(id)).toBeNull()
		})
	})
})
