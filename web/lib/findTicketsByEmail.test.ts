import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'
import { seedOrder } from '@/tests/helpers/seedOrder'

describe('findTicketsByEmail', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']
	let findTicketsByEmail: typeof import('./findTicketsByEmail').findTicketsByEmail

	const TONIGHT = 'details-tonight'
	const NEXT_MONTH = 'details-next-month'

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		;({ findTicketsByEmail } = await import('./findTicketsByEmail'))
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	it("lists a buyer's paid tickets for tonight across their orders, used ones included", async () => {
		const scannedAt = new Date('2026-12-05T21:04:00Z')
		const first = await seedOrder(sql, {
			eventId: TONIGHT,
			email: 'Sam@Example.com',
			// Different tiers at the same price, so the tier name decides their
			// order: two of the same tier tie down to random UUIDs
			tickets: [{ tierName: 'General Admission', status: 'used', scannedAt }, { tierName: 'Early Bird' }],
		})
		const second = await seedOrder(sql, { eventId: TONIGHT, email: 'sam@example.com', tickets: [{ tierName: 'VIP' }] })

		const tickets = await findTicketsByEmail('  SAM@example.COM ', TONIGHT)

		expect(tickets).toEqual([
			{ id: first[1].id, code: first[1].code, tierName: 'Early Bird', status: 'valid', scannedAt: null },
			{ id: first[0].id, code: first[0].code, tierName: 'General Admission', status: 'used', scannedAt },
			{ id: second[0].id, code: second[0].code, tierName: 'VIP', status: 'valid', scannedAt: null },
		])
	})

	it("leaves out other nights' tickets and unpaid orders", async () => {
		await seedOrder(sql, { eventId: NEXT_MONTH, email: 'jo@example.com', tickets: [{}] })
		await seedOrder(sql, { eventId: TONIGHT, email: 'jo@example.com', status: 'pending', tickets: [{}] })
		await seedOrder(sql, { eventId: TONIGHT, email: 'jo@example.com', status: 'refunded', tickets: [{}] })

		expect(await findTicketsByEmail('jo@example.com', TONIGHT)).toEqual([])
	})

	it('matches the whole address only — a partial one finds nothing', async () => {
		await seedOrder(sql, { eventId: TONIGHT, email: 'alex@example.com', tickets: [{}] })

		expect(await findTicketsByEmail('alex@example', TONIGHT)).toEqual([])
		expect(await findTicketsByEmail('lex@example.com', TONIGHT)).toEqual([])
		expect(await findTicketsByEmail('%@example.com', TONIGHT)).toEqual([])
	})
})
