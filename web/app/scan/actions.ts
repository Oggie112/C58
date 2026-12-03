'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { admitByCode, admitTicketIds } from '@/lib/admitTickets'
import { findTicketsByEmail, type DoorTicket } from '@/lib/findTicketsByEmail'
import { endScanSession, requireScanSession } from '@/lib/scanAuth'
import { getEventByDetailsId } from '@/sanity/fetch'
import { PUBLISHED_FETCH_OPTIONS } from '@/sanity/fetchOptions'

// The door scanner's server actions (9API.1, 9UI.3). Server actions are
// plain POST endpoints anyone can call, so each checks the session itself,
// first. Nothing here logs a ticket code or an email address.

export async function signOut(): Promise<void> {
	await endScanSession()
	redirect('/scan/login')
}

// Sanity document ids: letters, digits, dots, dashes and underscores
const EventDetailsId = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/)

const ScanSchema = z.object({
	eventDetailsId: EventDetailsId,
	code: z.string().max(100),
})

export type ScanResult =
	| { status: 'admitted'; tierName: string }
	| { status: 'already_used'; tierName: string; scannedAt: Date }
	| { status: 'cancelled' }
	| { status: 'wrong_event'; eventTitle: string | null; eventDate: string | null }
	| { status: 'unknown' }
	| { status: 'invalid' }

// A camera scan or a code typed in
export async function scanTicket(input: z.infer<typeof ScanSchema>): Promise<ScanResult> {
	await requireScanSession()
	const parsed = ScanSchema.safeParse(input)
	if (!parsed.success) return { status: 'invalid' }

	const result = await admitByCode(parsed.data.code, parsed.data.eventDetailsId)
	if (result.status !== 'wrong_event') return result

	// Name the other event, so staff can tell the buyer which night it's for
	const event = await getEventByDetailsId(result.eventDetailsId, PUBLISHED_FETCH_OPTIONS)
	return { status: 'wrong_event', eventTitle: event?.title ?? null, eventDate: event?.date ?? null }
}

const SearchSchema = z.object({
	eventDetailsId: EventDetailsId,
	email: z.email(),
})

export type SearchResult = { status: 'found'; tickets: DoorTicket[] } | { status: 'invalid' }

// No QR: the buyer's tickets for this event, by the email they bought with
export async function searchTickets(input: z.infer<typeof SearchSchema>): Promise<SearchResult> {
	await requireScanSession()
	const parsed = SearchSchema.safeParse(input)
	if (!parsed.success) return { status: 'invalid' }

	return { status: 'found', tickets: await findTicketsByEmail(parsed.data.email, parsed.data.eventDetailsId) }
}

const AdmitSchema = z.object({
	eventDetailsId: EventDetailsId,
	email: z.email(),
	// One buyer's tickets: orders cap at 10 per order, and a buyer could hold
	// a few orders, so 50 is generous
	ticketIds: z.array(z.uuid()).min(1).max(50),
})

export type AdmitSelectedResult =
	| { status: 'done'; admittedCount: number; notAdmittedCount: number; tickets: DoorTicket[] }
	| { status: 'invalid' }

// "Admit selected" after a search. Each ticket gets the same atomic flip as a
// scan, so one scanned on another phone meanwhile isn't admitted twice; the
// list is re-read so staff see why any weren't.
export async function admitSelected(input: z.infer<typeof AdmitSchema>): Promise<AdmitSelectedResult> {
	await requireScanSession()
	const parsed = AdmitSchema.safeParse(input)
	if (!parsed.success) return { status: 'invalid' }

	const { eventDetailsId, email } = parsed.data
	// A double-tapped checkbox shouldn't count as a refusal
	const ticketIds = [...new Set(parsed.data.ticketIds)]
	const admitted = await admitTicketIds(ticketIds, eventDetailsId)
	return {
		status: 'done',
		admittedCount: admitted.length,
		notAdmittedCount: ticketIds.length - admitted.length,
		tickets: await findTicketsByEmail(email, eventDetailsId),
	}
}
