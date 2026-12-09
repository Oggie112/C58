import { randomBytes } from 'node:crypto'
import type { TestDatabase } from './testDatabase'

// Inserts an order with one line per tier and the given tickets, straight
// into the Testcontainers database — for tests that start at the door,
// after payment, rather than going through reserve and confirm.

export interface SeedTicket {
	tierName?: string
	status?: 'valid' | 'used' | 'voided'
	scannedAt?: Date
}

export interface SeedOrderInput {
	eventId: string
	email: string
	status?: 'pending' | 'paid' | 'failed' | 'refunding' | 'refunded'
	tickets: SeedTicket[]
}

export interface SeededTicket {
	id: string
	code: string
	tierName: string
}

export function randomTicketCode(): string {
	return `C58-${randomBytes(8).toString('hex').toUpperCase()}`
}

export async function seedOrder(sql: TestDatabase['sql'], input: SeedOrderInput): Promise<SeededTicket[]> {
	const [order] = await sql<{ id: string }[]>`
		insert into orders (event_id, provider, provider_session_id, email, amount_total, status)
		values (${input.eventId}, 'sumup', ${`checkout-${randomBytes(8).toString('hex')}`}, ${input.email}, 1000, ${input.status ?? 'paid'})
		returning id
	`

	const seeded: SeededTicket[] = []
	for (const ticket of input.tickets) {
		const tierName = ticket.tierName ?? 'General Admission'
		const [item] = await sql<{ id: string }[]>`
			insert into order_items (order_id, tier_key, tier_name, unit_price, quantity)
			values (${order.id}, ${tierName.toLowerCase().replace(/\s+/g, '-')}, ${tierName}, 1000, 1)
			returning id
		`
		const code = randomTicketCode()
		const [row] = await sql<{ id: string }[]>`
			insert into tickets (order_item_id, ticket_code, status, scanned_at)
			values (${item.id}, ${code}, ${ticket.status ?? 'valid'}, ${ticket.scannedAt ?? null})
			returning id
		`
		seeded.push({ id: row.id, code, tierName })
	}
	return seeded
}
