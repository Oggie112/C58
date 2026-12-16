import {
	buttonHtml,
	emailLayoutHtml,
	escapeHtml,
	eventDetailsLine,
	orderSummaryHtml,
	orderSummaryText,
	subjectTitle,
	type EmailEvent,
	type RenderedEmail,
} from './emailLayout'
import type { OrderSummary } from './getOrderByToken'

export interface ConfirmationEmailInput {
	order: Pick<OrderSummary, 'lines' | 'tickets' | 'amountTotal'>
	// null if the event has since been removed from Sanity — the email still
	// carries the tickets, just without event details.
	event: EmailEvent | null
	orderUrl: string
}

// The attachment filename for a ticket's QR code — shared with the sender so
// the email body can tell buyers what to look for.
export function ticketAttachmentName(ticketCode: string): string {
	return `${ticketCode}.png`
}

export function renderConfirmationEmail({ order, event, orderUrl }: ConfirmationEmailInput): RenderedEmail {
	const subject = event ? `Your tickets for ${subjectTitle(event)}` : 'Your C58 tickets'
	const ticketCount = order.tickets.length
	const ticketNoun = ticketCount === 1 ? 'ticket' : 'tickets'

	const ticketRowsHtml = order.tickets
		.map(
			(ticket, index) => `
				<tr>
					<td style="padding:8px 0;border-bottom:1px solid #e5e5e5;">
						<strong>${escapeHtml(ticket.tierName)}</strong> &middot; ${index + 1} of ${ticketCount}<br>
						<span style="font-family:monospace;font-size:15px;letter-spacing:1px;">${escapeHtml(ticket.code)}</span>
					</td>
				</tr>`,
		)
		.join('')

	const html = emailLayoutHtml({
		subject,
		heading: "You're going",
		event,
		rowsHtml: `<tr>
						<td style="padding-top:24px;">
							Your ${ticketNoun} ${ticketCount === 1 ? 'is' : 'are'} below. <strong>Each QR code is attached to this email as an image</strong>, named after its ticket code &mdash; show it at the door on your phone or printed. The code underneath works if a scan fails.
						</td>
					</tr>
					<tr>
						<td style="padding-top:16px;">
							<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${ticketRowsHtml}
							</table>
						</td>
					</tr>
					<tr>
						<td style="padding-top:24px;">
							${buttonHtml('View your tickets online', orderUrl)}
						</td>
					</tr>
					<tr>
						<td style="padding-top:32px;">
							${orderSummaryHtml(order.lines, 'Total', order.amountTotal)}
						</td>
					</tr>
					<tr>
						<td style="padding-top:32px;font-size:13px;color:#555555;">
							Keep this email to yourself &mdash; anyone with these codes or the link above can use your tickets. Questions? Reply to this email.
						</td>
					</tr>`,
	})

	const text = [
		"YOU'RE GOING",
		...(event ? ['', event.title, eventDetailsLine(event)] : []),
		'',
		`Your ${ticketNoun} (each QR code is attached to this email as an image, named after its ticket code):`,
		...order.tickets.map((ticket, index) => `  ${ticket.tierName} · ${index + 1} of ${ticketCount}: ${ticket.code}`),
		'',
		`View your tickets online: ${orderUrl}`,
		'',
		...orderSummaryText(order.lines, 'Total', order.amountTotal),
		'',
		'Keep this email to yourself — anyone with these codes or the link above can use your tickets. Questions? Reply to this email.',
	].join('\n')

	return { subject, html, text }
}
