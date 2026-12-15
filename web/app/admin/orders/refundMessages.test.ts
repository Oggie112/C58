import type { RefundActionResult } from './actions'
import { refundMessage } from './refundMessages'

jest.mock('./actions', () => ({}))

describe('refundMessage', () => {
	it('shows success only when the order is refunded', () => {
		expect(refundMessage({ status: 'refunded', amountPence: 5000 })).toEqual({
			tone: 'success',
			text: 'Refunded £50.00. The tickets are cancelled and the places are back on sale.',
		})
		expect(refundMessage({ status: 'already_refunded' }).tone).toBe('success')
	})

	it.each<RefundActionResult['status']>([
		'not_found',
		'not_paid',
		'ticket_used',
		'in_progress',
		'payment_mismatch',
		'provider_refused',
		'provider_unavailable',
		'invalid',
	])('has an error message for %s', (status) => {
		const message = refundMessage({ status } as RefundActionResult)
		expect(message.tone).toBe('error')
		expect(message.text.length).toBeGreaterThan(10)
	})

	it("never says money went back when SumUp didn't confirm", () => {
		expect(refundMessage({ status: 'provider_unavailable' }).text).not.toMatch(/^Refunded/)
		expect(refundMessage({ status: 'provider_refused' }).text).toContain('Nothing was refunded')
	})
})
