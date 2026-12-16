import { sql } from './db'
import type { OrderStatus, TicketStatus } from './getOrderByToken'

// Reads for the admin orders pages (10UI.1). Signed-in admins only — the
// callers check the session. Only orders that took money: paid, refunding
// (held, so it can be found and retried) and refunded; never pending or
// failed checkouts.

export const ADMIN_SEARCH_LIMIT = 20

export type AdminOrderStatus = Extract<OrderStatus, 'paid' | 'refunding' | 'refunded'>

export interface AdminOrderMatch {
	id: string
	eventId: string // Sanity eventDetails _id
	status: AdminOrderStatus
	amountTotal: number // pence
	ticketCount: number
	createdAt: Date
}

export interface AdminTicket {
	code: string
	tierName: string
	status: TicketStatus
	scannedAt: Date | null
}

export interface AdminOrder extends AdminOrderMatch {
	email: string
	refundStartedAt: Date | null
	refundedAt: Date | null
	refundEmailSentAt: Date | null
	lines: { tierName: string; quantity: number; unitPrice: number }[]
	tickets: AdminTicket[]
}

interface MatchRow {
	id: string
	event_id: string
	status: AdminOrderStatus
	amount_total: number
	ticket_count: number
	created_at: Date
}

function toMatch(row: MatchRow): AdminOrderMatch {
	return {
		id: row.id,
		eventId: row.event_id,
		status: row.status,
		amountTotal: row.amount_total,
		ticketCount: row.ticket_count,
		createdAt: row.created_at,
	}
}

// Exact address, any case — the lower(email) index serves it. Newest first;
// the caller re-sorts by event date once it has the dates from Sanity.
export async function findAdminOrdersByEmail(email: string): Promise<AdminOrderMatch[]> {
	const rows = await sql<MatchRow[]>`
		select o.id, o.event_id, o.status, o.amount_total, o.created_at,
			(select count(*)::int from tickets t join order_items oi on oi.id = t.order_item_id where oi.order_id = o.id) as ticket_count
		from orders o
		where lower(o.email) = lower(${email.trim()})
			and o.status in ('paid', 'refunding', 'refunded')
		order by o.created_at desc
		limit ${ADMIN_SEARCH_LIMIT}
	`
	return rows.map(toMatch)
}

// The order holding this ticket code. Expects a code already normalised
// (see normaliseTicketCode); returns at most one order.
export async function findAdminOrderByCode(code: string): Promise<AdminOrderMatch[]> {
	const rows = await sql<MatchRow[]>`
		select o.id, o.event_id, o.status, o.amount_total, o.created_at,
			(select count(*)::int from tickets t2 join order_items oi2 on oi2.id = t2.order_item_id where oi2.order_id = o.id) as ticket_count
		from tickets t
		join order_items oi on oi.id = t.order_item_id
		join orders o on o.id = oi.order_id
		where t.ticket_code = ${code}
			and o.status in ('paid', 'refunding', 'refunded')
	`
	return rows.map(toMatch)
}

interface AdminOrderRow extends MatchRow {
	email: string
	refund_started_at: Date | null
	refunded_at: Date | null
	refund_email_sent_at: Date | null
}

export async function getAdminOrder(id: string): Promise<AdminOrder | null> {
	const [order] = await sql<AdminOrderRow[]>`
		select o.id, o.event_id, o.status, o.amount_total, o.created_at, o.email,
			o.refund_started_at, o.refunded_at, o.refund_email_sent_at,
			(select count(*)::int from tickets t join order_items oi on oi.id = t.order_item_id where oi.order_id = o.id) as ticket_count
		from orders o
		where o.id = ${id} and o.status in ('paid', 'refunding', 'refunded')
	`
	if (!order) return null

	const lines = await sql<{ tier_name: string; quantity: number; unit_price: number }[]>`
		select tier_name, quantity, unit_price from order_items
		where order_id = ${id}
		order by unit_price, tier_name, id
	`
	// Same order as the buyer's page (getOrderByToken)
	const tickets = await sql<{ ticket_code: string; tier_name: string; status: TicketStatus; scanned_at: Date | null }[]>`
		select t.ticket_code, oi.tier_name, t.status, t.scanned_at
		from tickets t
		join order_items oi on oi.id = t.order_item_id
		where oi.order_id = ${id}
		order by oi.unit_price, oi.tier_name, oi.id, t.id
	`

	return {
		...toMatch(order),
		email: order.email,
		refundStartedAt: order.refund_started_at,
		refundedAt: order.refunded_at,
		refundEmailSentAt: order.refund_email_sent_at,
		lines: lines.map((line) => ({ tierName: line.tier_name, quantity: line.quantity, unitPrice: line.unit_price })),
		tickets: tickets.map((ticket) => ({
			code: ticket.ticket_code,
			tierName: ticket.tier_name,
			status: ticket.status,
			scannedAt: ticket.scanned_at,
		})),
	}
}
