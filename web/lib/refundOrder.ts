import { sql } from './db'
import { REFUND_RETRY_AFTER_MINUTES } from './refundOrderTiming'
import { getCheckoutTransaction, getRefundedPence, refundTransaction, type RefundAttempt } from './sumup'

// Full-order refunds (Milestone 10, 10API.1–10API.3), from the admin page.
// The order of steps means a buyer can never have their money back and
// valid tickets at the same time:
//
// 1. Claim: one conditional UPDATE moves the order paid → refunding, only if
//    none of its tickets has been used. Two clicks can't both get past it,
//    and the door refuses the order's tickets from here on (it only admits
//    paid orders).
// 2. SumUp: find the payment on the checkout, check it's this order's
//    amount, see whether it's already refunded (a retry, or a refund made in
//    SumUp's app), and if not refund the whole payment.
// 3. Finish: one transaction voids the tickets, marks the order refunded and
//    puts the places back on sale.
//
// The order goes back to paid only when SumUp certainly refunded nothing.
// After a timeout or a SumUp error it stays refunding (tickets refused); a
// retry after REFUND_RETRY_AFTER_MINUTES takes the claim over and re-checks
// SumUp before doing anything.
//
// The amount is always the order's own amount_total, checked against what
// SumUp holds; nothing from the request.

export { REFUND_RETRY_AFTER_MINUTES }

export type RefundResult =
	| { status: 'refunded'; amountPence: number }
	| { status: 'already_refunded' }
	| { status: 'not_found' }
	// Pending or failed: there's no payment to refund
	| { status: 'not_paid' }
	// A ticket on the order has been scanned: a manager deals with it
	| { status: 'ticket_used' }
	// Another refund of this order started moments ago
	| { status: 'in_progress' }
	// SumUp's payment is missing or isn't this order's amount
	| { status: 'payment_mismatch' }
	// SumUp said no; nothing was refunded and the order is paid again
	| { status: 'provider_refused' }
	// SumUp didn't answer clearly; the order stays refunding, retry later
	| { status: 'provider_unavailable' }

interface Claim {
	amountTotal: number
	checkoutId: string
	// Taken over from an earlier attempt that never finished: SumUp may
	// already have refunded it, so nothing may put it back to paid
	resumed: boolean
}

export async function refundOrder(orderId: string): Promise<RefundResult> {
	const claim = await claimForRefund(orderId)
	if (!claim) return explainNoClaim(orderId)

	// Before the refund request, nothing has moved, unless an earlier
	// attempt got further than we can see
	const stopBeforeRefund = async (status: 'payment_mismatch' | 'provider_unavailable'): Promise<RefundResult> => {
		if (!claim.resumed) await releaseClaim(orderId)
		log(orderId, claim.amountTotal, status)
		return { status }
	}

	let transactionId: string
	try {
		const transaction = await getCheckoutTransaction(claim.checkoutId)
		if (!transaction || transaction.amountPence !== claim.amountTotal) {
			return stopBeforeRefund('payment_mismatch')
		}
		transactionId = transaction.id

		const refundedPence = await getRefundedPence(transactionId)
		if (refundedPence >= claim.amountTotal) return finish(orderId, claim.amountTotal)
		// Part of it refunded elsewhere: not something to settle here
		if (refundedPence > 0) return stopBeforeRefund('payment_mismatch')
	} catch (error) {
		console.error('[refund] SumUp lookup failed', { orderId, error })
		return stopBeforeRefund('provider_unavailable')
	}

	let attempt: RefundAttempt
	try {
		attempt = await refundTransaction(transactionId)
	} catch (error) {
		console.error('[refund] SumUp refund request failed', { orderId, error })
		return hold(orderId, claim.amountTotal)
	}

	if (attempt === 'accepted') return finish(orderId, claim.amountTotal)

	if (attempt === 'refused') {
		await releaseClaim(orderId)
		log(orderId, claim.amountTotal, 'provider_refused')
		return { status: 'provider_refused' }
	}

	// 409: believe it only once the refund shows on the transaction
	try {
		if ((await getRefundedPence(transactionId)) >= claim.amountTotal) {
			return finish(orderId, claim.amountTotal)
		}
	} catch (error) {
		console.error('[refund] SumUp re-check failed', { orderId, error })
	}
	return hold(orderId, claim.amountTotal)
}

async function claimForRefund(orderId: string): Promise<Claim | null> {
	const [row] = await sql<{ amount_total: number; provider_session_id: string; resumed: boolean }[]>`
		with previous as (
			select status from orders where id = ${orderId}
		)
		update orders o
		set status = 'refunding', refund_started_at = now()
		from previous
		where o.id = ${orderId}
			and (
				o.status = 'paid'
				or (o.status = 'refunding'
					and o.refund_started_at < now() - make_interval(mins => ${REFUND_RETRY_AFTER_MINUTES}))
			)
			and not exists (
				select 1 from tickets t
				join order_items oi on oi.id = t.order_item_id
				where oi.order_id = o.id and t.status = 'used'
			)
		returning o.amount_total, o.provider_session_id, previous.status = 'refunding' as resumed
	`
	return row ? { amountTotal: row.amount_total, checkoutId: row.provider_session_id, resumed: row.resumed } : null
}

async function explainNoClaim(orderId: string): Promise<RefundResult> {
	const [order] = await sql<{ status: string }[]>`select status from orders where id = ${orderId}`
	if (!order) return { status: 'not_found' }
	if (order.status === 'refunded') return { status: 'already_refunded' }
	if (order.status === 'refunding') return { status: 'in_progress' }
	if (order.status === 'paid') return { status: 'ticket_used' }
	return { status: 'not_paid' }
}

async function releaseClaim(orderId: string): Promise<void> {
	await sql`
		update orders set status = 'paid', refund_started_at = null
		where id = ${orderId} and status = 'refunding'
	`
}

function hold(orderId: string, amountPence: number): RefundResult {
	log(orderId, amountPence, 'provider_unavailable')
	return { status: 'provider_unavailable' }
}

async function finish(orderId: string, amountPence: number): Promise<RefundResult> {
	await sql.begin(async (tx) => {
		const [order] = await tx<{ event_id: string }[]>`
			update orders set status = 'refunded', refunded_at = now()
			where id = ${orderId} and status = 'refunding'
			returning event_id
		`
		// Another attempt finished it first
		if (!order) return

		await tx`
			update tickets set status = 'voided'
			where status = 'valid'
				and order_item_id in (select id from order_items where order_id = ${orderId})
		`

		// Back on sale (after the event it changes nothing: sales are closed)
		const items = await tx<{ tier_key: string; quantity: number }[]>`
			select tier_key, quantity from order_items where order_id = ${orderId}
		`
		for (const item of items) {
			await tx`
				update tiers set reserved = greatest(0, reserved - ${item.quantity})
				where event_id = ${order.event_id} and tier_key = ${item.tier_key}
			`
		}
	})
	log(orderId, amountPence, 'refunded')
	return { status: 'refunded', amountPence }
}

// Order id, amount and outcome only — never an email or a ticket code
function log(orderId: string, amountPence: number, outcome: RefundResult['status']): void {
	console.info('[refund]', { orderId, amountPence, outcome, at: new Date().toISOString() })
}
