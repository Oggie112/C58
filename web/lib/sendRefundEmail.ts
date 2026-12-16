import { createHash } from 'node:crypto'
import { getEventByDetailsId } from '@/sanity/fetch'
import { PUBLISHED_FETCH_OPTIONS } from '@/sanity/fetchOptions'
import { sendTransactionalEmail } from './brevo'
import { sql } from './db'
import { getOrderById } from './getOrderByToken'
import { renderRefundEmail } from './refundEmail'

// Emails the buyer once their order is refunded (10API.5). Called straight
// after the refund (via after()) and by the hourly retry, possibly at once,
// so it claims first, as sendOrderConfirmation does: refund_email_sent_at is
// set before sending, and reset if the send fails so the retry picks it up.
// A failed send never throws: the refund itself is already done. Accepted,
// as for confirmations: a crash mid-send leaves it looking sent.
export type RefundEmailOutcome = 'sent' | 'skipped' | 'failed'

export async function sendRefundEmail(orderId: string): Promise<RefundEmailOutcome> {
	const [claimed] = await sql<{ access_token: string | null }[]>`
		update orders set refund_email_sent_at = now()
		where id = ${orderId} and status = 'refunded' and refund_email_sent_at is null
		returning access_token
	`
	if (!claimed) return 'skipped'

	try {
		const order = await getOrderById(orderId)
		if (!order) throw new Error('order not found')
		const event = await getEventByDetailsId(order.eventId, PUBLISHED_FETCH_OPTIONS)

		const result = await sendTransactionalEmail({
			to: order.email,
			...renderRefundEmail({
				order,
				event: event && { title: event.title, date: event.date, time: event.time, location: event.location },
				orderUrl: claimed.access_token && `${process.env.NEXT_PUBLIC_SITE_URL}/orders/${claimed.access_token}`,
			}),
			idempotencyKey: refundEmailKey(orderId),
			tags: ['order-refund'],
		})
		if (result === 'duplicate') {
			console.warn(`Order ${orderId}: Brevo had already accepted this refund email — not sent again`)
		}
		return 'sent'
	} catch (error) {
		console.error(`Order ${orderId}: refund email failed — releasing the claim for a retry`, error)
		await sql`update orders set refund_email_sent_at = null where id = ${orderId}`.catch((resetError) => {
			console.error(`Order ${orderId}: could not release the refund email claim`, resetError)
		})
		return 'failed'
	}
}

// Brevo drops a repeated key for 30 minutes, and the order id is already the
// confirmation's: reusing it would lose the email for a refund made soon
// after buying, recorded here as sent. So a key of its own, but the same one
// on every attempt, so a retry of a send that did go through isn't a second
// email. A version 5 UUID: the name 'refund' in the order id's namespace.
export function refundEmailKey(orderId: string): string {
	const hash = createHash('sha1')
		.update(Buffer.from(orderId.replace(/-/g, ''), 'hex'))
		.update('refund')
		.digest()
		.subarray(0, 16)
	hash[6] = (hash[6] & 0x0f) | 0x50
	hash[8] = (hash[8] & 0x3f) | 0x80
	return hash.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}
