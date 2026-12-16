// Admin search results in the order an admin wants them (10UI.1): upcoming
// events first, soonest first; then past events, most recent first. Within
// an event, newest order first. An event Sanity can't name (deleted, or
// unpublished) goes last.

export interface DatedOrder {
	eventDate: string | null // YYYY-MM-DD
	createdAt: Date
}

export function sortAdminOrders<T extends DatedOrder>(orders: T[], today: string): T[] {
	const rank = (order: T): [number, number] => {
		if (!order.eventDate) return [2, 0]
		const day = Date.parse(order.eventDate)
		// Both groups sort day ascending; negating it makes past events most
		// recent first
		return order.eventDate >= today ? [0, day] : [1, -day]
	}

	return [...orders].sort((a, b) => {
		const [groupA, dayA] = rank(a)
		const [groupB, dayB] = rank(b)
		return groupA - groupB || dayA - dayB || b.createdAt.getTime() - a.createdAt.getTime()
	})
}
