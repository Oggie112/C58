import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'
import { seedOrder, type SeedOrderInput } from '@/tests/helpers/seedOrder'

// Against a real database: which orders an admin can find is a privacy
// boundary (one buyer's search must never show another's orders).
describe('admin order reads', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']
	let adminOrders: typeof import('./adminOrders')

	const EVENT = 'admin-orders-test-event'

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		adminOrders = await import('./adminOrders')
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	beforeEach(async () => {
		await sql`delete from tickets`
		await sql`delete from order_items`
		await sql`delete from orders`
	})

	// seedOrder returns tickets; the order id is found through the first one
	async function seed(input: Omit<SeedOrderInput, 'eventId'> & { eventId?: string }) {
		const tickets = await seedOrder(sql, { eventId: EVENT, ...input })
		const [{ order_id }] = await sql<{ order_id: string }[]>`
			select oi.order_id from tickets t join order_items oi on oi.id = t.order_item_id where t.ticket_code = ${tickets[0].code}
		`
		return { orderId: order_id, tickets }
	}

	describe('findAdminOrdersByEmail', () => {
		it("finds a buyer's orders by exact address in any case, and nobody else's", async () => {
			const { orderId } = await seed({ email: 'Sam.Buyer@Example.com', tickets: [{}, {}] })
			await seed({ email: 'someone-else@example.com', tickets: [{}] })
			await seed({ email: 'sam.buyer@example.co', tickets: [{}] })

			const found = await adminOrders.findAdminOrdersByEmail('  sam.buyer@EXAMPLE.com ')

			expect(found).toHaveLength(1)
			expect(found[0]).toMatchObject({ id: orderId, eventId: EVENT, status: 'paid', amountTotal: 1000, ticketCount: 2 })
			expect(found[0].createdAt).toBeInstanceOf(Date)
		})

		it('finds paid, refunding and refunded orders, never pending or failed', async () => {
			for (const status of ['paid', 'refunding', 'refunded', 'pending', 'failed'] as const) {
				await seed({ email: 'sam@example.com', status, tickets: [{}] })
			}

			const statuses = (await adminOrders.findAdminOrdersByEmail('sam@example.com')).map((order) => order.status)
			expect(statuses.sort()).toEqual(['paid', 'refunded', 'refunding'])
		})

		it(`returns at most ADMIN_SEARCH_LIMIT orders`, async () => {
			for (let i = 0; i < adminOrders.ADMIN_SEARCH_LIMIT + 2; i++) {
				await seed({ email: 'regular@example.com', tickets: [{}] })
			}
			expect(await adminOrders.findAdminOrdersByEmail('regular@example.com')).toHaveLength(adminOrders.ADMIN_SEARCH_LIMIT)
		})
	})

	describe('findAdminOrderByCode', () => {
		it('finds the one order holding the code, counting all its tickets', async () => {
			const { orderId, tickets } = await seed({ email: 'sam@example.com', tickets: [{}, {}, {}] })
			await seed({ email: 'other@example.com', tickets: [{}] })

			const found = await adminOrders.findAdminOrderByCode(tickets[1].code)
			expect(found).toHaveLength(1)
			expect(found[0]).toMatchObject({ id: orderId, ticketCount: 3 })
		})

		it("doesn't find a code on a pending order, or one that doesn't exist", async () => {
			const { tickets } = await seed({ email: 'sam@example.com', status: 'pending', tickets: [{}] })
			expect(await adminOrders.findAdminOrderByCode(tickets[0].code)).toEqual([])
			expect(await adminOrders.findAdminOrderByCode('C58-0000000000000000')).toEqual([])
		})
	})

	describe('getAdminOrder', () => {
		it('returns the order with its lines, tickets, scan times and refund dates', async () => {
			const scannedAt = new Date('2026-12-05T21:04:00Z')
			const { orderId } = await seed({
				email: 'sam@example.com',
				tickets: [{ tierName: 'VIP', status: 'used', scannedAt }, { tierName: 'General Admission' }],
			})

			const order = await adminOrders.getAdminOrder(orderId)

			expect(order).toMatchObject({
				id: orderId,
				email: 'sam@example.com',
				status: 'paid',
				ticketCount: 2,
				refundStartedAt: null,
				refundedAt: null,
				refundEmailSentAt: null,
			})
			expect(order?.lines.map((line) => line.tierName).sort()).toEqual(['General Admission', 'VIP'])
			const vip = order?.tickets.find((ticket) => ticket.tierName === 'VIP')
			expect(vip).toMatchObject({ status: 'used', scannedAt })
		})

		it("doesn't return a pending or failed order, or one that doesn't exist", async () => {
			const { orderId: pending } = await seed({ email: 'sam@example.com', status: 'pending', tickets: [{}] })
			const { orderId: failed } = await seed({ email: 'sam@example.com', status: 'failed', tickets: [{}] })

			expect(await adminOrders.getAdminOrder(pending)).toBeNull()
			expect(await adminOrders.getAdminOrder(failed)).toBeNull()
			expect(await adminOrders.getAdminOrder('7c9e6679-7425-40de-944b-e07fc1f90ae7')).toBeNull()
		})
	})
})
