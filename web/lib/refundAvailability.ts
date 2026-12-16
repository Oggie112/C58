import type { AdminOrderStatus, AdminTicket } from './adminOrders'
import { REFUND_RETRY_AFTER_MINUTES } from './refundOrderTiming'

// What the admin order page offers (10UI.1). Mirrors refundOrder's own
// checks so the page never shows a button the refund would refuse; the
// refund re-checks everything on the server regardless. TDate is string once
// the page has formatted the date for the client.
export type RefundAvailability<TDate = Date> =
	| { state: 'available' }
	// A ticket was scanned: a manager deals with it outside the system
	| { state: 'ticket_used' }
	// Claimed moments ago: another refund may still be running
	| { state: 'in_progress' }
	// Held (SumUp didn't confirm) long enough to retry
	| { state: 'held' }
	// emailSentAt: when the buyer was told; null until that email goes
	| { state: 'refunded'; refundedAt: TDate | null; emailSentAt: TDate | null }

export interface RefundableOrder {
	status: AdminOrderStatus
	refundStartedAt: Date | null
	refundedAt: Date | null
	refundEmailSentAt: Date | null
	tickets: Pick<AdminTicket, 'status'>[]
}

export function refundAvailability(order: RefundableOrder, now: Date): RefundAvailability {
	if (order.status === 'refunded') {
		return { state: 'refunded', refundedAt: order.refundedAt, emailSentAt: order.refundEmailSentAt }
	}

	if (order.status === 'refunding') {
		const retryFrom = (order.refundStartedAt?.getTime() ?? 0) + REFUND_RETRY_AFTER_MINUTES * 60_000
		return now.getTime() > retryFrom ? { state: 'held' } : { state: 'in_progress' }
	}

	if (order.tickets.some((ticket) => ticket.status === 'used')) return { state: 'ticket_used' }
	return { state: 'available' }
}
