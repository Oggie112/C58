import { sortAdminOrders, type DatedOrder } from './sortAdminOrders'

const TODAY = '2026-12-14'

function order(name: string, eventDate: string | null, createdAt = '2026-12-01T12:00:00Z'): DatedOrder & { name: string } {
	return { name, eventDate, createdAt: new Date(createdAt) }
}

describe('sortAdminOrders', () => {
	it('puts upcoming events first (soonest first), then past ones (most recent first), then unknown', () => {
		const sorted = sortAdminOrders(
			[
				order('past-old', '2026-10-01'),
				order('unknown', null),
				order('next-month', '2027-01-10'),
				order('past-recent', '2026-12-01'),
				order('tonight', TODAY),
				order('next-week', '2026-12-21'),
			],
			TODAY,
		)

		expect(sorted.map((o) => o.name)).toEqual(['tonight', 'next-week', 'next-month', 'past-recent', 'past-old', 'unknown'])
	})

	it('puts the newest order first within one event', () => {
		const sorted = sortAdminOrders(
			[order('older', '2026-12-21', '2026-11-01T12:00:00Z'), order('newer', '2026-12-21', '2026-12-01T12:00:00Z')],
			TODAY,
		)
		expect(sorted.map((o) => o.name)).toEqual(['newer', 'older'])
	})

	it('leaves its input alone', () => {
		const input = [order('past', '2026-10-01'), order('upcoming', '2026-12-21')]
		sortAdminOrders(input, TODAY)
		expect(input.map((o) => o.name)).toEqual(['past', 'upcoming'])
	})
})
