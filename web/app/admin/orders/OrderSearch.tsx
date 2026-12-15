'use client'

import { useState, type SubmitEvent } from 'react'
import Link from 'next/link'
import { formatEventDate } from '@/lib/dateFormat'
import { formatPence } from '@/lib/formatPence'
import { searchOrders, type AdminOrderListItem } from './actions'
import { ORDER_STATUS_LABELS } from './orderStatusLabel'

// Search by exact email or a ticket code. Through a server action, not a
// URL, so an address never ends up in request logs.

type Panel =
	| { status: 'idle' }
	| { status: 'invalid' }
	| { status: 'error' }
	| { status: 'found'; orders: AdminOrderListItem[] }

export default function OrderSearch() {
	const [query, setQuery] = useState('')
	const [panel, setPanel] = useState<Panel>({ status: 'idle' })
	const [pending, setPending] = useState(false)

	async function search(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault()
		setPending(true)
		try {
			setPanel(await searchOrders({ query }))
		} catch {
			setPanel({ status: 'error' })
		} finally {
			setPending(false)
		}
	}

	return (
		<div>
			<form onSubmit={search} className="flex gap-3 mb-6">
				<label htmlFor="order-search" className="sr-only">
					Email or ticket code
				</label>
				<input
					id="order-search"
					type="text"
					required
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Email or ticket code"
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
					<p className="font-body text-body text-c58-subtle">
						Enter the full email address the tickets were bought with, or a ticket code (C58-…).
					</p>
				)}
				{panel.status === 'error' && (
					<p className="font-body text-body text-c58-subtle">Couldn’t search just now. Check the connection and try again.</p>
				)}
				{panel.status === 'found' && panel.orders.length === 0 && (
					<p className="font-body text-body text-c58-subtle">
						No orders found. An email has to match exactly; check the spelling, or try a ticket code.
					</p>
				)}
			</div>

			{panel.status === 'found' && panel.orders.length > 0 && (
				<ul className="space-y-2">
					{panel.orders.map((order) => (
						<li key={order.id}>
							<Link
								href={`/admin/orders/${order.id}`}
								className="flex items-baseline justify-between gap-4 border border-c58-border px-4 py-3 hover:border-c58-ice-border"
							>
								<span className="font-body text-body text-c58-white">
									{order.eventTitle ?? 'Unknown event'}
									<span className="block text-c58-subtle text-label">
										{order.eventDate ? formatEventDate(order.eventDate) : 'No date'} · {order.ticketCount}{' '}
										{order.ticketCount === 1 ? 'ticket' : 'tickets'} · {formatPence(order.amountTotal)}
									</span>
								</span>
								<span
									className={`shrink-0 font-body text-label uppercase tracking-[0.15em] ${
										order.status === 'paid' ? 'text-c58-ice' : 'text-c58-subtle'
									}`}
								>
									{ORDER_STATUS_LABELS[order.status]}
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
