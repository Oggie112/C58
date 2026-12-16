import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { requireAdminSession } from '@/lib/adminAuth'
import { getAdminOrder } from '@/lib/adminOrders'
import { formatEventDate, formatSaleTime } from '@/lib/dateFormat'
import { formatPence } from '@/lib/formatPence'
import { refundAvailability, type RefundAvailability } from '@/lib/refundAvailability'
import { getEventByDetailsId } from '@/sanity/fetch'
import { PUBLISHED_FETCH_OPTIONS } from '@/sanity/fetchOptions'
import { ORDER_STATUS_LABELS } from '../orderStatusLabel'
import RefundPanel from './RefundPanel'

// One order, read-only, with Refund when it's allowed (10UI.1). Also the
// "what's the state of this order?" view for support questions.

const TICKET_STATUS_LABELS = { valid: 'Valid', used: 'Used', voided: 'Cancelled' } as const

function ukTime(instant: Date): string {
	return formatSaleTime(instant.toISOString())
}

export default async function AdminOrderPage({ params }: PageProps<'/admin/orders/[id]'>) {
	await requireAdminSession()
	const { id } = await params
	if (!z.uuid().safeParse(id).success) notFound()

	const order = await getAdminOrder(id)
	if (!order) notFound()

	const event = await getEventByDetailsId(order.eventId, PUBLISHED_FETCH_OPTIONS)
	// Read after the session cookie, so only ever at request time
	const availability = refundAvailability(order, new Date())
	const panelAvailability: RefundAvailability<string> =
		availability.state === 'refunded'
			? {
					state: 'refunded',
					refundedAt: availability.refundedAt && ukTime(availability.refundedAt),
					emailSentAt: availability.emailSentAt && ukTime(availability.emailSentAt),
				}
			: availability

	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<Link
					href="/admin/orders"
					className="inline-block font-body text-label uppercase tracking-[0.15em] text-c58-subtle hover:text-c58-white mb-10"
				>
					← Find another order
				</Link>
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">
					{event ? `${event.title} · ${formatEventDate(event.date)}` : 'Unknown event'}
				</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					{ORDER_STATUS_LABELS[order.status]}
				</h1>

				<dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-body text-body mb-12">
					<dt className="text-c58-subtle">Email</dt>
					<dd className="text-c58-white break-all">{order.email}</dd>
					<dt className="text-c58-subtle">Paid</dt>
					<dd className="text-c58-white">{formatPence(order.amountTotal)}</dd>
					<dt className="text-c58-subtle">Ordered</dt>
					<dd className="text-c58-white">{ukTime(order.createdAt)}</dd>
				</dl>

				<section className="mb-12">
					<h2 className="font-display font-bold text-headline uppercase tracking-[0.04em] text-c58-white mb-6">
						Tickets
					</h2>
					<ul className="font-body text-body text-c58-white space-y-1 mb-6">
						{order.lines.map((line, index) => (
							<li key={index}>
								{line.quantity} × {line.tierName} · {formatPence(line.unitPrice)}
							</li>
						))}
					</ul>
					<ul className="space-y-2">
						{order.tickets.map((ticket) => (
							<li
								key={ticket.code}
								className={`flex items-baseline justify-between gap-4 border border-c58-border px-4 py-3 ${
									ticket.status === 'valid' ? '' : 'opacity-60'
								}`}
							>
								<span className="font-body text-body text-c58-white">
									{ticket.tierName}
									<span className="block text-c58-subtle text-label font-mono">{ticket.code}</span>
								</span>
								<span className="shrink-0 font-body text-label uppercase tracking-[0.15em] text-c58-subtle">
									{TICKET_STATUS_LABELS[ticket.status]}
									{ticket.status === 'used' && ticket.scannedAt && ` · ${ukTime(ticket.scannedAt)}`}
								</span>
							</li>
						))}
					</ul>
				</section>

				<RefundPanel orderId={order.id} amountPence={order.amountTotal} availability={panelAvailability} />
			</div>
		</article>
	)
}
