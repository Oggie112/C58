import { sql } from './db'
import type { SessionKind } from './sessionToken'

const WINDOW_MINUTES = 10
// Generous on purpose — a real burst of simultaneous genuine buyers (a
// shared office/venue WiFi, a popular on-sale moment) should never trip
// this; it's aimed at obvious scripted floods, with Turnstile as the
// actual gate once it's crossed, not a hard block.
const MAX_ATTEMPTS_PER_WINDOW = 5

export async function checkRateLimit(ipAddress: string): Promise<{ limited: boolean }> {
	const cutoff = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000)

	// Opportunistic cleanup. The guarantee comes from pg_cron, which deletes
	// these every 5 minutes (compliance C2) so stored IPs don't outlive the
	// window on a quiet site; this keeps the table small wherever it's absent
	// (the Testcontainers database). The count below filters by time anyway.
	await sql`delete from reservation_attempts where created_at < ${cutoff}`

	const [{ count }] = await sql<{ count: number }[]>`
		select count(*)::int as count from reservation_attempts
		where ip_address = ${ipAddress} and created_at >= ${cutoff}
	`

	// Recorded regardless of outcome — a request that gets challenged still
	// counts, otherwise repeatedly failing the challenge would never itself
	// exhaust the window.
	await sql`insert into reservation_attempts (ip_address) values (${ipAddress})`

	return { limited: count >= MAX_ATTEMPTS_PER_WINDOW }
}

// Staff sign-in (door 9API.2, admin 10API.4). Shares the table, so the same
// pg_cron cleanup and retention apply (compliance C2); each area's prefix
// keeps its count apart from checkout's and from the other area's. Only
// failures count: staff on the venue's WiFi share an IP, and correct
// sign-ins shouldn't lock each other out. Ten guesses per 10 minutes is
// nothing against a passphrase-length code.
const MAX_FAILED_SIGN_INS_PER_WINDOW = 10

export async function isSignInLimited(kind: SessionKind, ipAddress: string): Promise<boolean> {
	const cutoff = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000)
	const [{ count }] = await sql<{ count: number }[]>`
		select count(*)::int as count from reservation_attempts
		where ip_address = ${kind.rateLimitPrefix + ipAddress} and created_at >= ${cutoff}
	`
	return count >= MAX_FAILED_SIGN_INS_PER_WINDOW
}

export async function recordFailedSignIn(kind: SessionKind, ipAddress: string): Promise<void> {
	await sql`insert into reservation_attempts (ip_address) values (${kind.rateLimitPrefix + ipAddress})`
}
