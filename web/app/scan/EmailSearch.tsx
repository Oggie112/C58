'use client'

import { useState, type SubmitEvent } from 'react'
import { formatSaleTime } from '@/lib/dateFormat'
import type { DoorTicket } from '@/lib/findTicketsByEmail'
import { admitSelected, searchTickets } from './actions'

// No QR? (9UI.3) Staff type the exact address the tickets were bought with,
// see that buyer's tickets for this event, untick anyone not coming in yet,
// and admit the rest. Each ticket gets the same one-time flip as a scan.

interface EmailSearchProps {
	eventDetailsId: string
	onAdmitted: (count: number) => void
	onOffline: () => void
}

type Panel =
	| { status: 'idle' }
	| { status: 'invalid' }
	| { status: 'found'; email: string; tickets: DoorTicket[]; note?: string }

function validIds(tickets: DoorTicket[]): Set<string> {
	return new Set(tickets.filter((ticket) => ticket.status === 'valid').map((ticket) => ticket.id))
}

export default function EmailSearch({ eventDetailsId, onAdmitted, onOffline }: EmailSearchProps) {
	const [email, setEmail] = useState('')
	const [panel, setPanel] = useState<Panel>({ status: 'idle' })
	const [selected, setSelected] = useState<Set<string>>(new Set())
	const [pending, setPending] = useState(false)

	async function search(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault()
		setPending(true)
		try {
			const result = await searchTickets({ eventDetailsId, email })
			if (result.status === 'invalid') {
				setPanel({ status: 'invalid' })
				return
			}
			setPanel({ status: 'found', email, tickets: result.tickets })
			// Everyone with a valid ticket ticked: the usual case is the whole group
			setSelected(validIds(result.tickets))
		} catch {
			onOffline()
		} finally {
			setPending(false)
		}
	}

	async function admit() {
		if (panel.status !== 'found' || selected.size === 0) return
		setPending(true)
		try {
			const result = await admitSelected({ eventDetailsId, email: panel.email, ticketIds: [...selected] })
			if (result.status === 'invalid') return
			if (result.admittedCount > 0) onAdmitted(result.admittedCount)
			if (result.notAdmittedCount === 0) {
				// All in: clear it, so the next guest doesn't inherit this
				// buyer's list (and a leftover ticket one tap away)
				setEmail('')
				setPanel({ status: 'idle' })
				setSelected(new Set())
				return
			}
			// Some refused: keep the list up, so staff can see which and why
			setPanel({
				status: 'found',
				email: panel.email,
				tickets: result.tickets,
				note: `${result.notAdmittedCount} couldn’t be admitted — probably scanned on another phone just now. See below.`,
			})
			setSelected(validIds(result.tickets))
		} catch {
			onOffline()
		} finally {
			setPending(false)
		}
	}

	function toggle(id: string) {
		setSelected((current) => {
			const next = new Set(current)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			return next
		})
	}

	return (
		<div>
			<form onSubmit={search} className="flex gap-3 mb-6">
				<label htmlFor="door-email" className="sr-only">
					Email the tickets were bought with
				</label>
				<input
					id="door-email"
					type="email"
					required
					value={email}
					onChange={(e) => setEmail(e.target.value)}
					placeholder="Email they bought with"
					autoComplete="off"
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					className="flex-1 min-w-0 bg-transparent border border-c58-border text-c58-white px-4 py-3 font-body text-body focus:border-c58-ice-border focus:outline-none"
				/>
				<button
					type="submit"
					disabled={pending}
					className="font-body text-label uppercase tracking-[0.15em] border border-c58-ice-border text-c58-ice px-5 disabled:opacity-30"
				>
					Find
				</button>
			</form>

			<div role="status">
				{panel.status === 'invalid' && (
					<p className="font-body text-body text-c58-subtle">That doesn’t look like an email address.</p>
				)}

				{panel.status === 'found' && panel.tickets.length === 0 && (
					<p className="font-body text-body text-c58-subtle">
						No tickets for that address at this event. Check the spelling. Refunded or cancelled tickets don’t show
						here, so if they have a QR or the code under it, scan or type that to check.
					</p>
				)}

				{panel.status === 'found' && panel.note && (
					<p className="font-body text-body text-c58-white mb-4">{panel.note}</p>
				)}
			</div>

			{panel.status === 'found' && panel.tickets.length > 0 && (
				<fieldset>
					<legend className="font-body text-label text-c58-subtle uppercase tracking-[0.15em] mb-3">
						Tickets for {panel.email}
					</legend>
					<ul className="space-y-2 mb-6">
						{panel.tickets.map((ticket) => (
							<li key={ticket.id}>
								<label
									className={`flex items-center gap-4 border border-c58-border px-4 py-3 ${
										ticket.status === 'valid' ? 'cursor-pointer' : 'opacity-60'
									}`}
								>
									<input
										type="checkbox"
										checked={selected.has(ticket.id)}
										disabled={ticket.status !== 'valid' || pending}
										onChange={() => toggle(ticket.id)}
										className="size-6 accent-c58-ice"
									/>
									<span className="flex-1 font-body text-body text-c58-white">
										{ticket.tierName}
										<span className="block text-c58-subtle text-label">
											…{ticket.code.slice(-4)}
											{ticket.status === 'used' &&
												ticket.scannedAt &&
												` · Used ${formatSaleTime(new Date(ticket.scannedAt).toISOString())}`}
											{ticket.status === 'voided' && ' · Cancelled'}
										</span>
									</span>
								</label>
							</li>
						))}
					</ul>
					<button
						type="button"
						onClick={admit}
						disabled={selected.size === 0 || pending}
						className="w-full font-body text-label uppercase tracking-[0.15em] bg-c58-ice text-c58-black px-8 py-4 disabled:opacity-30 disabled:cursor-not-allowed"
					>
						{selected.size === 0 ? 'Nobody selected' : `Admit ${selected.size}`}
					</button>
				</fieldset>
			)}
		</div>
	)
}
