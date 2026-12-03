import { sql } from './db'

// Door admission (9API.1). A ticket is admitted by flipping it from valid to
// used in one conditional UPDATE: Postgres locks the row, and a second scan
// of the same code (another phone, the same instant) re-checks the WHERE
// after the first commits, finds it used and updates nothing. So a code
// gets in once, however many devices scan it.
//
// Every flip is scoped to the event on the door: a ticket stays valid until
// scanned, so otherwise one for next month, or an unused one from a past
// event, would get in tonight. Tickets reach their event through
// order_items → orders.event_id (the Sanity eventDetails _id). Paid orders
// only, so a refunded order's tickets are refused even before Milestone 10
// voids them.

// generateTicketCode's shape. Typed codes are uppercased first, so a code
// read out and typed in lowercase still matches.
const TICKET_CODE_PATTERN = /^C58-[0-9A-F]{16}$/

export type AdmitResult =
	| { status: 'admitted'; tierName: string }
	| { status: 'already_used'; tierName: string; scannedAt: Date }
	// Voided (refunded), or its order isn't paid
	| { status: 'cancelled' }
	// A real ticket for a different event; the caller names it
	| { status: 'wrong_event'; eventDetailsId: string }
	| { status: 'unknown' }

export function normaliseTicketCode(code: string): string {
	return code.trim().toUpperCase()
}

export async function admitByCode(rawCode: string, eventDetailsId: string): Promise<AdmitResult> {
	const code = normaliseTicketCode(rawCode)
	// Anything else can't be one of ours: no query
	if (!TICKET_CODE_PATTERN.test(code)) return { status: 'unknown' }

	const [admitted] = await sql<{ tier_name: string }[]>`
		update tickets t
		set status = 'used', scanned_at = now()
		from order_items oi
		join orders o on o.id = oi.order_id
		where t.order_item_id = oi.id
			and t.ticket_code = ${code}
			and o.event_id = ${eventDetailsId}
			and o.status = 'paid'
			and t.status = 'valid'
		returning oi.tier_name
	`
	if (admitted) return { status: 'admitted', tierName: admitted.tier_name }

	return explainRefusal(code, eventDetailsId)
}

// Read only after the flip found nothing to do, so it can't race into an
// admission: at worst it explains a refusal with slightly newer state
async function explainRefusal(code: string, eventDetailsId: string): Promise<AdmitResult> {
	const [ticket] = await sql<
		{ status: 'valid' | 'used' | 'voided'; scanned_at: Date | null; tier_name: string; event_id: string; order_status: string }[]
	>`
		select t.status, t.scanned_at, oi.tier_name, o.event_id, o.status as order_status
		from tickets t
		join order_items oi on oi.id = t.order_item_id
		join orders o on o.id = oi.order_id
		where t.ticket_code = ${code}
	`
	if (!ticket) return { status: 'unknown' }
	// The wrong night matters more than its state on that night
	if (ticket.event_id !== eventDetailsId) return { status: 'wrong_event', eventDetailsId: ticket.event_id }
	if (ticket.status === 'voided' || ticket.order_status !== 'paid') return { status: 'cancelled' }
	if (ticket.status === 'used' && ticket.scanned_at) {
		return { status: 'already_used', tierName: ticket.tier_name, scannedAt: ticket.scanned_at }
	}
	// Valid, paid and for this event, yet the flip didn't take it: nothing
	// un-uses a ticket, so this shouldn't happen. Loud rather than a guess.
	throw new Error('Ticket admission: flip refused a valid ticket for this event')
}

// "Admit selected" after an email search (9UI.3): the same flip, for the
// tickets staff ticked. Returns the ids actually admitted — any left out were
// scanned on another phone meanwhile, or aren't valid tickets for this event,
// and the caller re-reads the list to show why.
export async function admitTicketIds(ticketIds: string[], eventDetailsId: string): Promise<string[]> {
	if (ticketIds.length === 0) return []

	const admitted = await sql<{ id: string }[]>`
		update tickets t
		set status = 'used', scanned_at = now()
		from order_items oi
		join orders o on o.id = oi.order_id
		where t.order_item_id = oi.id
			and t.id = any(${ticketIds})
			and o.event_id = ${eventDetailsId}
			and o.status = 'paid'
			and t.status = 'valid'
		returning t.id
	`
	return admitted.map((ticket) => ticket.id)
}
