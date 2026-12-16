import { refundAvailability, type RefundableOrder } from './refundAvailability'

const NOW = new Date('2026-12-14T20:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

function order(overrides: Partial<RefundableOrder> = {}): RefundableOrder {
	return {
		status: 'paid',
		refundStartedAt: null,
		refundedAt: null,
		refundEmailSentAt: null,
		tickets: [{ status: 'valid' }, { status: 'valid' }],
		...overrides,
	}
}

describe('refundAvailability', () => {
	it('offers a refund for a paid order with no ticket used', () => {
		expect(refundAvailability(order(), NOW)).toEqual({ state: 'available' })
	})

	it('offers none once any ticket has been used', () => {
		expect(refundAvailability(order({ tickets: [{ status: 'valid' }, { status: 'used' }] }), NOW)).toEqual({
			state: 'ticket_used',
		})
	})

	it('shows a claim under 2 minutes old as in progress, and an older one as held (retry allowed)', () => {
		expect(refundAvailability(order({ status: 'refunding', refundStartedAt: minutesAgo(1) }), NOW)).toEqual({
			state: 'in_progress',
		})
		expect(refundAvailability(order({ status: 'refunding', refundStartedAt: minutesAgo(3) }), NOW)).toEqual({
			state: 'held',
		})
	})

	it('treats exactly 2 minutes as still in progress, matching the claim', () => {
		expect(refundAvailability(order({ status: 'refunding', refundStartedAt: minutesAgo(2) }), NOW).state).toBe(
			'in_progress',
		)
	})

	it('shows a refunded order with its date and when the buyer was emailed, whatever its tickets', () => {
		const refundedAt = minutesAgo(60)
		const refundEmailSentAt = minutesAgo(59)
		expect(
			refundAvailability(
				order({ status: 'refunded', refundedAt, refundEmailSentAt, tickets: [{ status: 'voided' }] }),
				NOW,
			),
		).toEqual({ state: 'refunded', refundedAt, emailSentAt: refundEmailSentAt })
	})
})
