import { renderRefundEmail } from './refundEmail'
import * as fixtures from '../tests/fixtures/confirmationEmail'

describe('renderRefundEmail', () => {
	const input = { order: fixtures.twoTicketOrder, event: fixtures.event, orderUrl: fixtures.orderUrl }

	it('says how much went back, where, when to expect it, and that the tickets are cancelled', () => {
		const { subject, html, text } = renderRefundEmail(input)

		expect(subject).toBe('Your refund for Beach Party')
		for (const body of [html, text]) {
			expect(body).toContain("We've refunded £35.00 to the card you paid with. It usually arrives within a few working days.")
			expect(body).toContain("Every ticket on this order is cancelled and won't get you in")
			expect(body).toContain('20 November 2026 · Doors 22:00 · Market Square, St Neots')
			expect(body).toContain(fixtures.orderUrl)
		}
		expect(text).toContain('Refunded: £35.00')
	})

	it('never carries a ticket code, even when the order it is given has them', () => {
		const { html, text } = renderRefundEmail(input)

		expect(html + text).not.toMatch(/C58-[0-9A-F]{16}/)
	})

	it('still makes sense when the event has gone from Sanity', () => {
		const { subject, text } = renderRefundEmail({ ...input, event: null })

		expect(subject).toBe('Your C58 refund')
		expect(text).toContain("We've refunded £35.00")
	})

	it('leaves the link out when there is no order page', () => {
		const { html, text } = renderRefundEmail({ ...input, orderUrl: null })

		expect(html).not.toContain('<a ')
		expect(text).not.toContain('View your order')
	})

	it('escapes Sanity content in the HTML and keeps the subject on one line', () => {
		const { subject, html } = renderRefundEmail({
			...input,
			order: { ...fixtures.twoTicketOrder, lines: [{ tierName: '<b>VIP</b>', quantity: 1, unitPrice: 3500 }] },
			event: fixtures.hostileEvent,
		})

		expect(html).not.toContain('<script>')
		expect(html).not.toContain('<img src=x')
		expect(html).not.toContain('<b>VIP</b>')
		expect(subject).not.toMatch(/[\r\n]/)
	})
})
