'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatPence } from '@/lib/formatPence'
import type { RefundAvailability } from '@/lib/refundAvailability'
import { refund } from '../actions'
import { refundMessage, type RefundMessage } from '../refundMessages'

// The refund control on the admin order page (10UI.1). Always rendered in
// the same place, whatever the order's state, so the result message
// survives the page refreshing underneath it. The button only offers what
// refundOrder would allow; the server decides regardless.

interface RefundPanelProps {
	orderId: string
	amountPence: number
	// Dates arrive formatted: the page formats them in UK time
	availability: RefundAvailability<string>
}

const buttonClass =
	'font-body text-label uppercase tracking-[0.15em] px-8 py-3.5 disabled:opacity-30 disabled:cursor-not-allowed'

export default function RefundPanel({ orderId, amountPence, availability }: RefundPanelProps) {
	const router = useRouter()
	const [confirming, setConfirming] = useState(false)
	const [pending, setPending] = useState(false)
	const [message, setMessage] = useState<RefundMessage | null>(null)
	const confirmHeading = useRef<HTMLHeadingElement>(null)
	const openButton = useRef<HTMLButtonElement>(null)
	const amount = formatPence(amountPence)
	const retry = availability.state === 'held'

	// Into the confirmation when it opens, so a screen reader hears what
	// it's about to confirm
	useEffect(() => {
		if (confirming) confirmHeading.current?.focus()
	}, [confirming])

	function cancel() {
		setConfirming(false)
		// After the confirmation unmounts
		requestAnimationFrame(() => openButton.current?.focus())
	}

	async function confirm() {
		setPending(true)
		try {
			setMessage(refundMessage(await refund({ orderId })))
		} catch {
			setMessage({ tone: 'error', text: 'Couldn’t reach the server. Reload the page to see where the refund got to.' })
		} finally {
			setPending(false)
			setConfirming(false)
			// The order changed (or may have): re-read it
			router.refresh()
		}
	}

	return (
		<section aria-labelledby="refund-heading" className="mb-12">
			<h2
				id="refund-heading"
				className="font-display font-bold text-headline uppercase tracking-[0.04em] text-c58-white mb-6"
			>
				Refund
			</h2>

			{message && (
				<p
					role={message.tone === 'error' ? 'alert' : 'status'}
					className={`font-body text-body mb-6 ${message.tone === 'error' ? 'text-c58-white' : 'text-c58-ice'}`}
				>
					{message.text}
				</p>
			)}

			{availability.state === 'refunded' && (
				<div className="font-body text-body text-c58-subtle space-y-2">
					<p>Refunded{availability.refundedAt && ` on ${availability.refundedAt}`}. The tickets are cancelled.</p>
					<p>
						{availability.emailSentAt
							? `Buyer emailed on ${availability.emailSentAt}.`
							: 'The buyer’s email hasn’t gone yet. It’s sent just after the refund, and retried every hour if that fails.'}
					</p>
				</div>
			)}
			{availability.state === 'ticket_used' && (
				<p className="font-body text-body text-c58-subtle">
					A ticket on this order has been used, so it can’t be refunded here. A manager deals with it.
				</p>
			)}
			{availability.state === 'in_progress' && (
				<p className="font-body text-body text-c58-subtle">
					A refund is under way. Its tickets won’t get in meanwhile. Reload in a couple of minutes.
				</p>
			)}
			{retry && !confirming && (
				<p className="font-body text-body text-c58-subtle mb-6">
					SumUp didn’t confirm this refund, so it’s on hold and its tickets won’t get in. It’s retried
					automatically every hour, or try again now.
				</p>
			)}

			{(availability.state === 'available' || retry) && !confirming && (
				<button
					ref={openButton}
					type="button"
					onClick={() => setConfirming(true)}
					className={`${buttonClass} border border-c58-ice-border text-c58-ice`}
				>
					{retry ? 'Try again' : `Refund ${amount}`}
				</button>
			)}

			{confirming && (
				<div className="border border-c58-ice-border p-6">
					<h3 ref={confirmHeading} tabIndex={-1} className="font-body text-body text-c58-white mb-4 focus:outline-none">
						{retry ? `Try the ${amount} refund again?` : `Refund ${amount} to the card that paid?`}
					</h3>
					<ul className="font-body text-body text-c58-subtle list-disc pl-5 space-y-1 mb-6">
						{retry && <li>SumUp is checked first, so the money can’t go back twice.</li>}
						<li>Every ticket on this order is cancelled and won’t get in.</li>
						<li>The places go back on sale, if the event hasn’t happened.</li>
						<li>The buyer is emailed.</li>
						<li>SumUp keeps its fee on the original payment.</li>
						<li>This can’t be undone.</li>
					</ul>
					<div className="flex flex-wrap gap-3">
						<button
							type="button"
							onClick={confirm}
							disabled={pending}
							className={`${buttonClass} bg-c58-ice text-c58-black`}
						>
							{pending ? 'Refunding…' : `Refund ${amount}`}
						</button>
						<button
							type="button"
							onClick={cancel}
							disabled={pending}
							className={`${buttonClass} text-c58-subtle hover:text-c58-white`}
						>
							Cancel
						</button>
					</div>
				</div>
			)}
		</section>
	)
}
