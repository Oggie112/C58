import {
	buttonHtml,
	emailLayoutHtml,
	eventDetailsLine,
	orderSummaryHtml,
	orderSummaryText,
	subjectTitle,
	type EmailEvent,
	type RenderedEmail,
} from './emailLayout'
import { formatPence } from './formatPence'
import type { OrderSummary } from './getOrderByToken'

export interface RefundEmailInput {
	order: Pick<OrderSummary, 'lines' | 'amountTotal'>
	// null if the event has since been removed from Sanity
	event: EmailEvent | null
	// null for an order from before order pages existed (no access token)
	orderUrl: string | null
}

// Tells the buyer their money is on its way back and their tickets no longer
// work (10API.5). No ticket codes or QR codes: there's nothing left to show
// at the door.
export function renderRefundEmail({ order, event, orderUrl }: RefundEmailInput): RenderedEmail {
	const subject = event ? `Your refund for ${subjectTitle(event)}` : 'Your C58 refund'
	const heading = 'Your refund'
	const amount = formatPence(order.amountTotal)
	const refunded = `We've refunded ${amount} to the card you paid with. It usually arrives within a few working days.`
	const cancelled = "Every ticket on this order is cancelled and won't get you in, including any QR codes you've saved or shared."
	const questions = 'Questions? Reply to this email.'

	const html = emailLayoutHtml({
		subject,
		heading,
		event,
		rowsHtml: `<tr><td style="padding-top:24px;">${refunded}</td></tr>
					<tr><td style="padding-top:16px;">${cancelled}</td></tr>
					<tr><td style="padding-top:32px;">${orderSummaryHtml(order.lines, 'Refunded', order.amountTotal)}</td></tr>
					${orderUrl ? `<tr><td style="padding-top:24px;">${buttonHtml('View your order', orderUrl)}</td></tr>` : ''}
					<tr><td style="padding-top:32px;font-size:13px;color:#555555;">${questions}</td></tr>`,
	})

	const text = [
		heading.toUpperCase(),
		...(event ? ['', event.title, eventDetailsLine(event)] : []),
		'',
		refunded,
		'',
		cancelled,
		'',
		...orderSummaryText(order.lines, 'Refunded', order.amountTotal),
		...(orderUrl ? ['', `View your order: ${orderUrl}`] : []),
		'',
		questions,
	].join('\n')

	return { subject, html, text }
}
