'use server'

import { after } from 'next/server'
import { z } from 'zod'
import { requireAdminSession } from '@/lib/adminAuth'
import { findAdminOrderByCode, findAdminOrdersByEmail, type AdminOrderMatch } from '@/lib/adminOrders'
import { normaliseTicketCode, TICKET_CODE_PATTERN } from '@/lib/ticketCode'
import { londonDate } from '@/lib/dateFormat'
import { refundOrder, type RefundResult } from '@/lib/refundOrder'
import { sendRefundEmail } from '@/lib/sendRefundEmail'
import { sortAdminOrders } from '@/lib/sortAdminOrders'
import { getEventByDetailsId } from '@/sanity/fetch'
import { PUBLISHED_FETCH_OPTIONS } from '@/sanity/fetchOptions'

// Admin orders actions (10UI.1). Server actions are public POST endpoints,
// so each checks the admin session itself, first. Search input never goes
// in a URL (it would land in request logs), and nothing here logs it.

export interface AdminOrderListItem extends AdminOrderMatch {
	eventTitle: string | null
	eventDate: string | null // YYYY-MM-DD
}

export type SearchOrdersResult = { status: 'found'; orders: AdminOrderListItem[] } | { status: 'invalid' }

const SearchSchema = z.object({ query: z.string().max(200) })

// An exact email address, or a ticket code typed or pasted any old way
export async function searchOrders(input: z.infer<typeof SearchSchema>): Promise<SearchOrdersResult> {
	await requireAdminSession()
	const parsed = SearchSchema.safeParse(input)
	if (!parsed.success) return { status: 'invalid' }

	const query = parsed.data.query.trim()
	const code = normaliseTicketCode(query)
	let matches: AdminOrderMatch[]
	if (z.email().safeParse(query).success) matches = await findAdminOrdersByEmail(query)
	else if (TICKET_CODE_PATTERN.test(code)) matches = await findAdminOrderByCode(code)
	else return { status: 'invalid' }

	// Published event names and dates, one lookup per event (cached)
	const eventIds = [...new Set(matches.map((match) => match.eventId))]
	const events = new Map(
		await Promise.all(
			eventIds.map(async (id) => [id, await getEventByDetailsId(id, PUBLISHED_FETCH_OPTIONS)] as const),
		),
	)
	const orders = matches.map((match) => ({
		...match,
		eventTitle: events.get(match.eventId)?.title ?? null,
		eventDate: events.get(match.eventId)?.date ?? null,
	}))

	return { status: 'found', orders: sortAdminOrders(orders, londonDate(new Date())) }
}

const RefundSchema = z.object({ orderId: z.uuid() })

export type RefundActionResult = RefundResult | { status: 'invalid' }

// The order id is the only input: the amount, and whether a refund is
// allowed at all, are decided on the server by refundOrder
export async function refund(input: z.infer<typeof RefundSchema>): Promise<RefundActionResult> {
	await requireAdminSession()
	const parsed = RefundSchema.safeParse(input)
	if (!parsed.success) return { status: 'invalid' }

	const { orderId } = parsed.data
	const result = await refundOrder(orderId)
	// after(): the admin sees the refund without waiting on Brevo. The hourly
	// job emails a held refund it finishes itself, and retries a failed send.
	if (result.status === 'refunded') after(() => sendRefundEmail(orderId))
	return result
}
