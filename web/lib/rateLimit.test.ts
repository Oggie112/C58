import { startTestDatabase, type TestDatabase } from '@/tests/helpers/testDatabase'

// The door-scanner sign-in limit shares checkout's table, so the thing to
// prove is that the two counts stay apart, in both directions
describe('door-scanner sign-in limit', () => {
	let db: TestDatabase
	let sql: TestDatabase['sql']
	let rateLimit: typeof import('./rateLimit')

	const IP = '203.0.113.7'

	beforeAll(async () => {
		db = await startTestDatabase()
		sql = db.sql
		// Dynamic, after startTestDatabase — see its note on lib/db.ts
		rateLimit = await import('./rateLimit')
	}, 60_000)

	afterAll(async () => {
		await db.stop()
	})

	beforeEach(async () => {
		await sql`delete from reservation_attempts`
	})

	it('locks an IP out on the tenth wrong code, not before', async () => {
		for (let attempt = 0; attempt < 9; attempt++) await rateLimit.recordFailedScanLogin(IP)
		expect(await rateLimit.isScanLoginLimited(IP)).toBe(false)

		await rateLimit.recordFailedScanLogin(IP)
		expect(await rateLimit.isScanLoginLimited(IP)).toBe(true)
		expect(await rateLimit.isScanLoginLimited('198.51.100.1')).toBe(false)
	})

	it("doesn't count checkout attempts against sign-in, or wrong codes against checkout", async () => {
		for (let attempt = 0; attempt < 10; attempt++) await rateLimit.checkRateLimit(IP)
		expect(await rateLimit.isScanLoginLimited(IP)).toBe(false)

		await sql`delete from reservation_attempts`
		for (let attempt = 0; attempt < 10; attempt++) await rateLimit.recordFailedScanLogin(IP)
		expect(await rateLimit.checkRateLimit(IP)).toEqual({ limited: false })
	})

	it('forgets wrong codes after the 10-minute window', async () => {
		const elevenMinutesAgo = new Date(Date.now() - 11 * 60 * 1000)
		for (let attempt = 0; attempt < 10; attempt++) {
			await sql`insert into reservation_attempts (ip_address, created_at) values (${'scan-login:' + IP}, ${elevenMinutesAgo})`
		}
		expect(await rateLimit.isScanLoginLimited(IP)).toBe(false)
	})
})
