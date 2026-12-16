import { sql } from './db'
import { retryInSequence, RETRY_BATCH_SIZE, type RetrySummary } from './retryInSequence'
import { sendRefundEmail } from './sendRefundEmail'

// Scheduled retry for refunded orders whose buyer hasn't been emailed
// (10API.5): a failed send, or a held refund the hourly job has just
// finished. No grace period, so the latter goes out in the same run; the
// sender's claim already stops it racing a send in flight. Counts only:
// printed in public GitHub Actions logs.
export async function retryUnsentRefundEmails(): Promise<RetrySummary> {
	const orders = await sql<{ id: string }[]>`
		select id from orders
		where status = 'refunded' and refund_email_sent_at is null
		order by refunded_at
		limit ${RETRY_BATCH_SIZE}
	`

	const { counts, stoppedEarly } = await retryInSequence(
		orders.map((order) => order.id),
		['sent', 'skipped', 'failed'] as const,
		sendRefundEmail,
	)
	return { found: orders.length, ...counts, stoppedEarly }
}
