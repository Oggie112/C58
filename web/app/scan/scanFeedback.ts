import { formatEventDate, formatSaleTime } from '@/lib/dateFormat'
import type { ScanResult } from './actions'

// What staff see after a scan (9UI.2): read at a glance under pressure, so a
// colour and two or three words first, detail second.

export type Feedback =
	| ScanResult
	// Admitted from an email search: a count (possibly 1), no tier
	| { status: 'admitted_by_email'; count: number }
	// The request never reached the server
	| { status: 'offline' }

export interface FeedbackView {
	tone: 'admit' | 'refuse' | 'offline'
	heading: string
	detail: string
}

export function describeFeedback(feedback: Feedback): FeedbackView {
	switch (feedback.status) {
		case 'admitted':
			return { tone: 'admit', heading: 'Admit', detail: feedback.tierName }
		case 'admitted_by_email':
			return { tone: 'admit', heading: 'Admit', detail: `${feedback.count} ${feedback.count === 1 ? 'ticket' : 'tickets'}` }
		case 'already_used':
			return {
				tone: 'refuse',
				heading: 'Already used',
				detail: `Scanned ${formatSaleTime(new Date(feedback.scannedAt).toISOString())} · ${feedback.tierName}`,
			}
		case 'wrong_event':
			return {
				tone: 'refuse',
				heading: 'Wrong event',
				detail:
					feedback.eventTitle && feedback.eventDate
						? `This ticket is for ${feedback.eventTitle}, ${formatEventDate(feedback.eventDate)}`
						: 'This ticket is for a different event',
			}
		case 'cancelled':
			return { tone: 'refuse', heading: 'Cancelled', detail: 'This ticket was refunded or cancelled' }
		case 'unknown':
		case 'invalid':
			return { tone: 'refuse', heading: 'Not a C58 ticket', detail: 'Check it’s the right QR code, or search by email' }
		case 'offline':
			return { tone: 'offline', heading: 'No connection', detail: 'Nothing was checked. Try again, or use the printed door list' }
	}
}

// Phones that can vibrate (Android): one short buzz to admit, a long
// stutter to stop. iPhones can't (no Vibration API), so the flash leads.
export const VIBRATION: Record<FeedbackView['tone'], number[]> = {
	admit: [120],
	refuse: [300, 100, 300, 100, 300],
	offline: [300, 100, 300, 100, 300],
}
