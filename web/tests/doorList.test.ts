import fs from 'node:fs'
import path from 'node:path'
import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'
import { seedOrder } from '@/tests/helpers/seedOrder'

// The printed door list is a query run by hand in Supabase's SQL editor
// (supabase/queries/door-list.sql), not app code: this runs the file as
// written, so a schema change can't quietly break it.

const QUERY_FILE = path.resolve(__dirname, '../../supabase/queries/door-list.sql')
const PLACEHOLDER = 'PASTE_EVENT_DETAILS_ID'

interface DoorListRow {
	email: string
	tickets: string
	tier: string
	code: string
	scanned: string
	in: string
}

describe('door list query', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	async function doorList(eventDetailsId: string): Promise<DoorListRow[]> {
		const query = fs.readFileSync(QUERY_FILE, 'utf8')
		// The quoted one in the WHERE clause, not the mention in the comments.
		// Test ids only, never input: the file is meant to be edited by hand
		const filled = query.replace(`'${PLACEHOLDER}'`, `'${eventDetailsId}'`)
		expect(filled).not.toContain(`'${PLACEHOLDER}'`)
		return sql.unsafe<DoorListRow[]>(filled)
	}

	it("lists the event's paid tickets by buyer, with any already scanned marked", async () => {
		const event = 'details-door-list'
		// 21:04 UTC in December is 21:04 in London
		const scannedAt = new Date('2026-12-05T21:04:00Z')
		const sam = await seedOrder(sql, {
			eventId: event,
			email: 'Sam@Example.com',
			tickets: [{ tierName: 'VIP' }, { tierName: 'General Admission', status: 'used', scannedAt }],
		})
		const alex = await seedOrder(sql, { eventId: event, email: 'alex@example.com', tickets: [{}] })

		expect(await doorList(event)).toEqual([
			{ email: 'alex@example.com', tickets: '1', tier: 'General Admission', code: alex[0].code, scanned: '', in: '' },
			{ email: 'sam@example.com', tickets: '2', tier: 'General Admission', code: sam[1].code, scanned: 'Used 21:04', in: '' },
			{ email: 'sam@example.com', tickets: '2', tier: 'VIP', code: sam[0].code, scanned: '', in: '' },
		])
	})

	it('leaves out cancelled tickets, unpaid and refunded orders, and other events', async () => {
		const event = 'details-door-list-filters'
		await seedOrder(sql, { eventId: event, email: 'jo@example.com', tickets: [{ status: 'voided' }] })
		await seedOrder(sql, { eventId: event, email: 'jo@example.com', status: 'pending', tickets: [{}] })
		await seedOrder(sql, { eventId: event, email: 'jo@example.com', status: 'refunded', tickets: [{}] })
		await seedOrder(sql, { eventId: 'details-another-night', email: 'jo@example.com', tickets: [{}] })

		expect(await doorList(event)).toEqual([])
	})
})
