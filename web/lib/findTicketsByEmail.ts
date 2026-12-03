import { sql } from './db'

// Door email search (9UI.3): a buyer without their QR gives the address
// they bought with, and staff see that buyer's tickets for tonight's event
// only. Exact match, ignoring case (the orders_email_lower_idx index): a
// typo finds nothing rather than someone else's tickets. Paid orders only.

export interface DoorTicket {
	id: string
	code: string
	tierName: string
	status: 'valid' | 'used' | 'voided'
	scannedAt: Date | null
}

export async function findTicketsByEmail(email: string, eventDetailsId: string): Promise<DoorTicket[]> {
	const rows = await sql<
		{ id: string; ticket_code: string; tier_name: string; status: DoorTicket['status']; scanned_at: Date | null }[]
	>`
		select t.id, t.ticket_code, oi.tier_name, t.status, t.scanned_at
		from tickets t
		join order_items oi on oi.id = t.order_item_id
		join orders o on o.id = oi.order_id
		where lower(o.email) = lower(${email.trim()})
			and o.event_id = ${eventDetailsId}
			and o.status = 'paid'
		order by o.created_at, oi.unit_price, oi.tier_name, oi.id, t.id
	`
	return rows.map((row) => ({
		id: row.id,
		code: row.ticket_code,
		tierName: row.tier_name,
		status: row.status,
		scannedAt: row.scanned_at,
	}))
}
