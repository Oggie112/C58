import { formatPence } from '@/lib/formatPence'
import type { RefundActionResult } from './actions'

// What the admin sees after pressing Refund, for every result refundOrder
// can give. 'success' only when the refund is done.
export interface RefundMessage {
	tone: 'success' | 'error'
	text: string
}

export function refundMessage(result: RefundActionResult): RefundMessage {
	switch (result.status) {
		case 'refunded':
			return {
				tone: 'success',
				text: `Refunded ${formatPence(result.amountPence)}. The tickets are cancelled and the places are back on sale.`,
			}
		case 'already_refunded':
			return { tone: 'success', text: 'This order was already refunded.' }
		case 'not_found':
			return { tone: 'error', text: 'Order not found.' }
		case 'not_paid':
			return { tone: 'error', text: 'This order was never paid, so there is nothing to refund.' }
		case 'ticket_used':
			return { tone: 'error', text: "A ticket on this order has been used, so it can't be refunded here." }
		case 'in_progress':
			return { tone: 'error', text: 'A refund for this order is already under way. Try again in a couple of minutes.' }
		case 'payment_mismatch':
			return {
				tone: 'error',
				text: "SumUp's payment doesn't match this order, so nothing was sent. Check the payment in SumUp before going further.",
			}
		case 'provider_refused':
			return { tone: 'error', text: 'SumUp refused the refund. Nothing was refunded and the order is unchanged.' }
		case 'provider_unavailable':
			return {
				tone: 'error',
				text: "SumUp didn't confirm the refund. The order is on hold and its tickets won't get in. It'll be retried automatically, or try again in a couple of minutes.",
			}
		case 'invalid':
			return { tone: 'error', text: 'Something went wrong. Reload the page and try again.' }
	}
}
