import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'
import { randomTicketCode, seedOrder } from '@/tests/helpers/seedOrder'

// Committed for the same reason as reserveOrder.concurrency.test.ts: "a code
// gets in once, and only on its own night" is the door's whole guarantee,
// and it rests on Postgres row locking, which only a real database shows.
describe('door admission', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']
	let admitByCode: typeof import('./admitTickets').admitByCode
	let admitTicketIds: typeof import('./admitTickets').admitTicketIds

	const TONIGHT = 'details-tonight'
	const NEXT_MONTH = 'details-next-month'

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		;({ admitByCode, admitTicketIds } = await import('./admitTickets'))
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	async function ticketState(id: string) {
		const [row] = await sql<{ status: string; scanned_at: Date | null }[]>`select status, scanned_at from tickets where id = ${id}`
		return row
	}

	describe('admitByCode', () => {
		it('admits a valid ticket once, then reports when it was used', async () => {
			const [ticket] = await seedOrder(sql, { eventId: TONIGHT, email: 'a@example.com', tickets: [{ tierName: 'VIP' }] })

			expect(await admitByCode(ticket.code, TONIGHT)).toEqual({ status: 'admitted', tierName: 'VIP' })
			const after = await ticketState(ticket.id)
			expect(after.status).toBe('used')
			expect(after.scanned_at).toBeInstanceOf(Date)

			expect(await admitByCode(ticket.code, TONIGHT)).toEqual({
				status: 'already_used',
				tierName: 'VIP',
				scannedAt: after.scanned_at,
			})
		})

		it('accepts a code typed in lowercase with stray spaces', async () => {
			const [ticket] = await seedOrder(sql, { eventId: TONIGHT, email: 'b@example.com', tickets: [{}] })
			expect((await admitByCode(`  ${ticket.code.toLowerCase()} `, TONIGHT)).status).toBe('admitted')
		})

		it("refuses another night's ticket, and leaves it valid for that night", async () => {
			const [ticket] = await seedOrder(sql, { eventId: NEXT_MONTH, email: 'c@example.com', tickets: [{}] })

			expect(await admitByCode(ticket.code, TONIGHT)).toEqual({ status: 'wrong_event', eventDetailsId: NEXT_MONTH })
			expect((await ticketState(ticket.id)).status).toBe('valid')
			expect((await admitByCode(ticket.code, NEXT_MONTH)).status).toBe('admitted')
		})

		it('calls a used ticket from another night the wrong event, not used', async () => {
			const [ticket] = await seedOrder(sql, {
				eventId: NEXT_MONTH,
				email: 'd@example.com',
				tickets: [{ status: 'used', scannedAt: new Date() }],
			})
			expect((await admitByCode(ticket.code, TONIGHT)).status).toBe('wrong_event')
		})

		it('refuses a voided ticket, and a valid one on a refunded order without touching it', async () => {
			const [voided] = await seedOrder(sql, { eventId: TONIGHT, email: 'e@example.com', tickets: [{ status: 'voided' }] })
			const [refunded] = await seedOrder(sql, { eventId: TONIGHT, email: 'f@example.com', status: 'refunded', tickets: [{}] })

			expect(await admitByCode(voided.code, TONIGHT)).toEqual({ status: 'cancelled' })
			expect(await admitByCode(refunded.code, TONIGHT)).toEqual({ status: 'cancelled' })
			expect((await ticketState(refunded.id)).status).toBe('valid')
		})

		it('refuses a ticket while its order is being refunded', async () => {
			const [ticket] = await seedOrder(sql, { eventId: TONIGHT, email: 'r@example.com', status: 'refunding', tickets: [{}] })

			expect(await admitByCode(ticket.code, TONIGHT)).toEqual({ status: 'cancelled' })
			expect((await ticketState(ticket.id)).status).toBe('valid')
		})

		it("doesn't recognise a well-formed code that isn't ours, or anything else", async () => {
			expect(await admitByCode(randomTicketCode(), TONIGHT)).toEqual({ status: 'unknown' })
			expect(await admitByCode('https://example.com/not-a-ticket', TONIGHT)).toEqual({ status: 'unknown' })
			expect(await admitByCode('', TONIGHT)).toEqual({ status: 'unknown' })
		})

		it('lets a code in exactly once when several phones scan it at the same moment', async () => {
			const [ticket] = await seedOrder(sql, { eventId: TONIGHT, email: 'g@example.com', tickets: [{}] })

			const results = await Promise.all(Array.from({ length: 5 }, () => admitByCode(ticket.code, TONIGHT)))

			expect(results.filter((result) => result.status === 'admitted')).toHaveLength(1)
			expect(results.filter((result) => result.status === 'already_used')).toHaveLength(4)
		})
	})

	describe('admitTicketIds', () => {
		it("admits only the valid tickets for tonight's event", async () => {
			const [first, second, used] = await seedOrder(sql, {
				eventId: TONIGHT,
				email: 'h@example.com',
				tickets: [{}, {}, { status: 'used', scannedAt: new Date() }],
			})
			const [otherNight] = await seedOrder(sql, { eventId: NEXT_MONTH, email: 'h@example.com', tickets: [{}] })

			const admitted = await admitTicketIds([first.id, second.id, used.id, otherNight.id], TONIGHT)

			expect(admitted.sort()).toEqual([first.id, second.id].sort())
			expect((await ticketState(otherNight.id)).status).toBe('valid')
		})

		it("doesn't admit a ticket scanned on another phone at the same moment", async () => {
			const [ticket] = await seedOrder(sql, { eventId: TONIGHT, email: 'i@example.com', tickets: [{}] })

			const [scan, selected] = await Promise.all([admitByCode(ticket.code, TONIGHT), admitTicketIds([ticket.id], TONIGHT)])

			const admissions = (scan.status === 'admitted' ? 1 : 0) + selected.length
			expect(admissions).toBe(1)
		})

		it('does nothing for an empty selection', async () => {
			expect(await admitTicketIds([], TONIGHT)).toEqual([])
		})
	})
})
