import { describeFeedback } from './scanFeedback'

describe('describeFeedback', () => {
	it('admits with the tier, or the number let in from a search', () => {
		expect(describeFeedback({ status: 'admitted', tierName: 'VIP' })).toEqual({ tone: 'admit', heading: 'Admit', detail: 'VIP' })
		expect(describeFeedback({ status: 'admitted_by_email', count: 1 }).detail).toBe('1 ticket')
		expect(describeFeedback({ status: 'admitted_by_email', count: 3 }).detail).toBe('3 tickets')
	})

	it('says when a used ticket was scanned, in UK time', () => {
		expect(
			describeFeedback({ status: 'already_used', tierName: 'General Admission', scannedAt: new Date('2026-07-04T20:04:00Z') }),
		).toEqual({ tone: 'refuse', heading: 'Already used', detail: 'Scanned 4 Jul, 9:04 pm · General Admission' })
	})

	it("names the other event's night, or says it's another event if unknown", () => {
		expect(describeFeedback({ status: 'wrong_event', eventTitle: 'Open Decks', eventDate: '2026-05-16' }).detail).toBe(
			'This ticket is for Open Decks, 16 May 2026',
		)
		expect(describeFeedback({ status: 'wrong_event', eventTitle: null, eventDate: null }).detail).toBe(
			'This ticket is for a different event',
		)
	})

	it('refuses cancelled, unknown and malformed codes; offline is its own tone', () => {
		expect(describeFeedback({ status: 'cancelled' })).toMatchObject({ tone: 'refuse', heading: 'Cancelled' })
		expect(describeFeedback({ status: 'unknown' })).toMatchObject({ tone: 'refuse', heading: 'Not a C58 ticket' })
		expect(describeFeedback({ status: 'invalid' })).toMatchObject({ tone: 'refuse', heading: 'Not a C58 ticket' })
		expect(describeFeedback({ status: 'offline' })).toMatchObject({ tone: 'offline', heading: 'No connection' })
	})
})
