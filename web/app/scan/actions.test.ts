import { admitByCode, admitTicketIds } from '@/lib/admitTickets'
import { findTicketsByEmail } from '@/lib/findTicketsByEmail'
import { requireScanSession } from '@/lib/scanAuth'
import { getEventByDetailsId } from '@/sanity/fetch'
import { admitSelected, scanTicket, searchTickets } from './actions'

jest.mock('next/navigation', () => ({ redirect: jest.fn() }))
jest.mock('@/lib/scanAuth', () => ({ requireScanSession: jest.fn(), endScanSession: jest.fn() }))
jest.mock('@/lib/admitTickets', () => ({ admitByCode: jest.fn(), admitTicketIds: jest.fn() }))
jest.mock('@/lib/findTicketsByEmail', () => ({ findTicketsByEmail: jest.fn() }))
jest.mock('@/sanity/fetch', () => ({ getEventByDetailsId: jest.fn() }))
jest.mock('@/sanity/fetchOptions', () => ({ PUBLISHED_FETCH_OPTIONS: { perspective: 'published' } }))

const EVENT = 'details-tonight'
const CODE = 'C58-0123456789ABCDEF'
const TICKET_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const OTHER_TICKET_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

describe('door scanner actions', () => {
	beforeEach(() => {
		jest.mocked(requireScanSession).mockReset().mockResolvedValue({ role: 'staff', expiresAt: Date.now() + 60_000 })
		jest.mocked(admitByCode).mockReset()
		jest.mocked(admitTicketIds).mockReset()
		jest.mocked(findTicketsByEmail).mockReset().mockResolvedValue([])
		jest.mocked(getEventByDetailsId).mockReset()
	})

	describe('without a session', () => {
		// requireScanSession redirects by throwing, as Next's redirect() does
		beforeEach(() => {
			jest.mocked(requireScanSession).mockRejectedValue(new Error('NEXT_REDIRECT'))
		})

		it.each([
			['scanTicket', () => scanTicket({ eventDetailsId: EVENT, code: CODE })],
			['searchTickets', () => searchTickets({ eventDetailsId: EVENT, email: 'sam@example.com' })],
			['admitSelected', () => admitSelected({ eventDetailsId: EVENT, email: 'sam@example.com', ticketIds: [TICKET_ID] })],
		])('%s touches nothing', async (_name, call) => {
			await expect(call()).rejects.toThrow('NEXT_REDIRECT')
			expect(admitByCode).not.toHaveBeenCalled()
			expect(admitTicketIds).not.toHaveBeenCalled()
			expect(findTicketsByEmail).not.toHaveBeenCalled()
		})
	})

	describe('scanTicket', () => {
		it('passes the result straight through', async () => {
			jest.mocked(admitByCode).mockResolvedValue({ status: 'admitted', tierName: 'VIP' })

			expect(await scanTicket({ eventDetailsId: EVENT, code: CODE })).toEqual({ status: 'admitted', tierName: 'VIP' })
			expect(admitByCode).toHaveBeenCalledWith(CODE, EVENT)
		})

		it("names the other event for another night's ticket", async () => {
			jest.mocked(admitByCode).mockResolvedValue({ status: 'wrong_event', eventDetailsId: 'details-may' })
			jest.mocked(getEventByDetailsId).mockResolvedValue({
				title: 'Open Decks',
				date: '2026-05-16',
				slug: { _type: 'slug', current: 'open-decks' },
			} as Awaited<ReturnType<typeof getEventByDetailsId>>)

			expect(await scanTicket({ eventDetailsId: EVENT, code: CODE })).toEqual({
				status: 'wrong_event',
				eventTitle: 'Open Decks',
				eventDate: '2026-05-16',
			})
			expect(getEventByDetailsId).toHaveBeenCalledWith('details-may', { perspective: 'published' })
		})

		it("still refuses another night's ticket if that event can't be found", async () => {
			jest.mocked(admitByCode).mockResolvedValue({ status: 'wrong_event', eventDetailsId: 'details-deleted' })
			jest.mocked(getEventByDetailsId).mockResolvedValue(null)

			expect(await scanTicket({ eventDetailsId: EVENT, code: CODE })).toEqual({
				status: 'wrong_event',
				eventTitle: null,
				eventDate: null,
			})
		})

		it('rejects a malformed event id or an oversized code without a lookup', async () => {
			expect(await scanTicket({ eventDetailsId: "x' or 1=1", code: CODE })).toEqual({ status: 'invalid' })
			expect(await scanTicket({ eventDetailsId: EVENT, code: 'x'.repeat(101) })).toEqual({ status: 'invalid' })
			expect(admitByCode).not.toHaveBeenCalled()
		})
	})

	describe('searchTickets', () => {
		it("returns the buyer's tickets for this event", async () => {
			const tickets = [{ id: TICKET_ID, code: CODE, tierName: 'VIP', status: 'valid' as const, scannedAt: null }]
			jest.mocked(findTicketsByEmail).mockResolvedValue(tickets)

			expect(await searchTickets({ eventDetailsId: EVENT, email: 'sam@example.com' })).toEqual({ status: 'found', tickets })
			expect(findTicketsByEmail).toHaveBeenCalledWith('sam@example.com', EVENT)
		})

		it('rejects something that is not an email address', async () => {
			expect(await searchTickets({ eventDetailsId: EVENT, email: 'sam' })).toEqual({ status: 'invalid' })
			expect(findTicketsByEmail).not.toHaveBeenCalled()
		})
	})

	describe('admitSelected', () => {
		it('admits the selection, counts any refused, and re-reads the list', async () => {
			jest.mocked(admitTicketIds).mockResolvedValue([TICKET_ID])

			const result = await admitSelected({
				eventDetailsId: EVENT,
				email: 'sam@example.com',
				ticketIds: [TICKET_ID, OTHER_TICKET_ID],
			})

			expect(result).toEqual({ status: 'done', admittedCount: 1, notAdmittedCount: 1, tickets: [] })
			expect(admitTicketIds).toHaveBeenCalledWith([TICKET_ID, OTHER_TICKET_ID], EVENT)
			expect(findTicketsByEmail).toHaveBeenCalledWith('sam@example.com', EVENT)
		})

		it("doesn't count a repeated id as a refusal", async () => {
			jest.mocked(admitTicketIds).mockResolvedValue([TICKET_ID])

			const result = await admitSelected({ eventDetailsId: EVENT, email: 'sam@example.com', ticketIds: [TICKET_ID, TICKET_ID] })

			expect(result).toMatchObject({ admittedCount: 1, notAdmittedCount: 0 })
			expect(admitTicketIds).toHaveBeenCalledWith([TICKET_ID], EVENT)
		})

		it('rejects an empty selection or ids that are not ticket ids', async () => {
			expect(await admitSelected({ eventDetailsId: EVENT, email: 'sam@example.com', ticketIds: [] })).toEqual({ status: 'invalid' })
			expect(
				await admitSelected({ eventDetailsId: EVENT, email: 'sam@example.com', ticketIds: ['not-a-uuid'] }),
			).toEqual({ status: 'invalid' })
			expect(admitTicketIds).not.toHaveBeenCalled()
		})
	})
})
