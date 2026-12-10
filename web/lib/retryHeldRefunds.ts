import { sql } from './db'
import { refundOrder, REFUND_RETRY_AFTER_MINUTES } from './refundOrder'
import { retryInSequence } from './retryInSequence'

// Each refund is up to three SumUp calls: 10 stays well inside pg_net's 60s
export const HELD_REFUND_BATCH_SIZE = 10

export interface HeldRefundSummary {
	found: number
	refunded: number
	// SumUp still unclear: stays refunding for the next run
	failed: number
	// Anything else (SumUp refused and the order is paid again, a mismatch
	// for a manager, another attempt running) — the admin page shows which
	other: number
	stoppedEarly: boolean
}

// Scheduled retry for refunds left on hold (Milestone 10): an order stays
// refunding when SumUp didn't answer clearly, so nobody has to remember to
// click Refund again. Only orders an admin already chose to refund — this
// never starts a refund. refundOrder re-checks SumUp before anything, so a
// refund that did go through is finished, not repeated. Counts only: printed
// in public GitHub Actions logs.
export async function retryHeldRefunds(): Promise<HeldRefundSummary> {
	const orders = await sql<{ id: string }[]>`
		select id from orders
		where status = 'refunding'
			and refund_started_at < now() - make_interval(mins => ${REFUND_RETRY_AFTER_MINUTES})
		order by refund_started_at
		limit ${HELD_REFUND_BATCH_SIZE}
	`

	// Three unclear answers in a row means SumUp is down: stop, next run
	const { counts, stoppedEarly } = await retryInSequence(
		orders.map((order) => order.id),
		['refunded', 'failed', 'other'] as const,
		async (orderId) => {
			try {
				const result = await refundOrder(orderId)
				if (result.status === 'refunded') return 'refunded'
				if (result.status === 'provider_unavailable') return 'failed'
				return 'other'
			} catch (error) {
				console.error('[refund] held refund retry failed', { orderId, error })
				return 'failed'
			}
		},
	)
	return { found: orders.length, ...counts, stoppedEarly }
}
