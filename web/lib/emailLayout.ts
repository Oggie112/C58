import { formatEventDate } from './dateFormat'
import { formatPence } from './formatPence'
import type { OrderLine } from './getOrderByToken'

// The parts every order email shares (confirmation, refund).

export interface EmailEvent {
	title: string
	date: string // YYYY-MM-DD
	time?: string
	location?: string
}

export interface RenderedEmail {
	subject: string
	html: string
	text: string
}

// Everything interpolated into the HTML passes through here: event titles,
// locations and tier names come from Sanity, which isn't trusted markup.
export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')
}

// Collapsed to one line: a line break in a Sanity title must not reach the
// Subject header.
export function subjectTitle(event: EmailEvent): string {
	return event.title.replace(/\s+/g, ' ').trim()
}

export function eventDetailsLine(event: EmailEvent): string {
	return [formatEventDate(event.date), event.time && `Doors ${event.time}`, event.location].filter(Boolean).join(' · ')
}

export function buttonHtml(label: string, url: string): string {
	return `<a href="${escapeHtml(url)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;padding:12px 20px;font-weight:bold;">${escapeHtml(label)}</a>`
}

export function orderSummaryHtml(lines: OrderLine[], totalLabel: string, totalPence: number): string {
	const lineRowsHtml = lines
		.map(
			(line) => `
				<tr>
					<td style="padding:4px 0;">${line.quantity} &times; ${escapeHtml(line.tierName)}</td>
					<td style="padding:4px 0;text-align:right;">${formatPence(line.unitPrice * line.quantity)}</td>
				</tr>`,
		)
		.join('')

	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
								<tr><td colspan="2" style="padding-bottom:4px;font-weight:bold;">Order summary</td></tr>${lineRowsHtml}
								<tr>
									<td style="padding-top:8px;border-top:1px solid #e5e5e5;font-weight:bold;">${escapeHtml(totalLabel)}</td>
									<td style="padding-top:8px;border-top:1px solid #e5e5e5;text-align:right;font-weight:bold;">${formatPence(totalPence)}</td>
								</tr>
							</table>`
}

export function orderSummaryText(lines: OrderLine[], totalLabel: string, totalPence: number): string[] {
	return [
		'Order summary',
		...lines.map((line) => `  ${line.quantity} × ${line.tierName}: ${formatPence(line.unitPrice * line.quantity)}`),
		`  ${totalLabel}: ${formatPence(totalPence)}`,
	]
}

interface EmailLayoutInput {
	subject: string
	heading: string
	// null if the event has since been removed from Sanity
	event: EmailEvent | null
	// Table rows, already escaped
	rowsHtml: string
}

// Plain HTML with inline styles and table layout — what email clients
// reliably render. Dark text on white: no dark-mode theming to go wrong.
export function emailLayoutHtml({ subject, heading, event, rowsHtml }: EmailLayoutInput): string {
	return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;color:#111111;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
		<tr>
			<td align="center" style="padding:24px 16px;">
				<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
					<tr><td style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#555555;">C58 &middot; Courtyard 58</td></tr>
					<tr><td style="padding-top:8px;font-size:26px;font-weight:bold;">${escapeHtml(heading)}</td></tr>
					${
						event
							? `<tr><td style="padding-top:8px;font-size:18px;font-weight:bold;">${escapeHtml(event.title)}</td></tr>
					<tr><td style="color:#555555;">${escapeHtml(eventDetailsLine(event))}</td></tr>`
							: ''
					}
					${rowsHtml}
				</table>
			</td>
		</tr>
	</table>
</body>
</html>`
}
