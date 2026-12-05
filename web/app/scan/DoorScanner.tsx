'use client'

import Link from 'next/link'
import { useRef, useState, type SubmitEvent } from 'react'
import { formatEventDate } from '@/lib/dateFormat'
import type { DoorEvent } from '@/lib/doorNight'
import { scanTicket, signOut } from './actions'
import EmailSearch from './EmailSearch'
import FeedbackFlash from './FeedbackFlash'
import type { Feedback } from './scanFeedback'
import { useQrScanner, type CameraState } from './useQrScanner'

// The door scanner (9UI.1–9UI.3), for one event. Covers the whole screen,
// site navigation included: it's a tool, used one-handed at a busy door.

// A QR held in front of the camera is read many times a second; the same
// code inside this window is one scan, not a string of "already used"s
const SAME_CODE_IGNORED_FOR_MS = 4000

const CAMERA_MESSAGES: Record<Exclude<CameraState, 'scanning'>, string> = {
	starting: 'Starting the camera…',
	denied: 'Camera blocked. Allow camera access for this site in your browser settings, then reload.',
	unavailable: 'No camera available. Search by email or type the code instead.',
}

export default function DoorScanner({ event }: { event: DoorEvent }) {
	const video = useRef<HTMLVideoElement>(null)
	const [feedback, setFeedback] = useState<Feedback | null>(null)
	const [checking, setChecking] = useState(false)
	const [admittedHere, setAdmittedHere] = useState(0)
	const [typedCode, setTypedCode] = useState('')
	const lastCameraCode = useRef<{ code: string; at: number } | null>(null)

	async function check(code: string) {
		setChecking(true)
		try {
			const result = await scanTicket({ eventDetailsId: event.eventDetailsId, code })
			if (result.status === 'admitted') setAdmittedHere((count) => count + 1)
			setFeedback(result)
		} catch {
			// The action never answered: nothing was checked or changed
			setFeedback({ status: 'offline' })
		} finally {
			setChecking(false)
		}
	}

	function onCameraCode(raw: string) {
		if (checking) return
		const code = raw.trim().toUpperCase()
		const last = lastCameraCode.current
		if (last && last.code === code && Date.now() - last.at < SAME_CODE_IGNORED_FOR_MS) return
		lastCameraCode.current = { code, at: Date.now() }
		void check(code)
	}

	const camera = useQrScanner(video, onCameraCode, feedback !== null || checking)

	async function submitTypedCode(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault()
		if (!typedCode.trim() || checking) return
		await check(typedCode)
		setTypedCode('')
	}

	return (
		<div className="fixed inset-0 z-50 overflow-y-auto bg-c58-black">
			<div className="max-w-[560px] mx-auto px-4 pt-6 pb-16">
				<header className="flex items-start justify-between gap-4 mb-6">
					<div>
						<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-1">Door</p>
						<h1 className="font-display font-bold text-headline uppercase leading-none tracking-[0.04em] text-c58-white">
							{event.title}
						</h1>
						<p className="font-body text-label text-c58-subtle mt-1">{formatEventDate(event.date)}</p>
					</div>
					<p className="text-right font-body text-label text-c58-subtle uppercase tracking-[0.15em]">
						<span className="block font-display font-bold text-headline text-c58-white">{admittedHere}</span>
						in on this phone
					</p>
				</header>

				<div className="relative aspect-square w-full overflow-hidden bg-c58-void border border-c58-border mb-8">
					<video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />
					{camera === 'scanning' ? (
						// The aiming square
						<div aria-hidden="true" className="absolute inset-[18%] border-2 border-c58-ice/80" />
					) : (
						<p className="absolute inset-0 flex items-center justify-center p-8 text-center font-body text-body text-c58-subtle">
							{CAMERA_MESSAGES[camera]}
						</p>
					)}
					{checking && (
						<p className="absolute bottom-0 inset-x-0 bg-c58-black/80 py-2 text-center font-body text-label uppercase tracking-[0.15em] text-c58-ice">
							Checking…
						</p>
					)}
				</div>

				<section aria-labelledby="no-qr" className="mb-10">
					<h2 id="no-qr" className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">
						No QR code?
					</h2>
					<EmailSearch
						eventDetailsId={event.eventDetailsId}
						onAdmitted={(count) => {
							setAdmittedHere((current) => current + count)
							setFeedback({ status: 'admitted_by_email', count })
						}}
						onOffline={() => setFeedback({ status: 'offline' })}
					/>

					<form onSubmit={submitTypedCode} className="flex gap-3 mt-8">
						<label htmlFor="door-code" className="sr-only">
							Ticket code
						</label>
						<input
							id="door-code"
							value={typedCode}
							onChange={(e) => setTypedCode(e.target.value)}
							placeholder="Or type the code: C58-…"
							autoComplete="off"
							autoCapitalize="characters"
							autoCorrect="off"
							spellCheck={false}
							className="flex-1 min-w-0 bg-transparent border border-c58-border text-c58-white px-4 py-3 font-body text-body focus:border-c58-ice-border focus:outline-none"
						/>
						<button
							type="submit"
							disabled={checking}
							className="font-body text-label uppercase tracking-[0.15em] border border-c58-ice-border text-c58-ice px-5 disabled:opacity-30"
						>
							Check
						</button>
					</form>
				</section>

				<footer className="flex justify-between gap-6 border-t border-c58-border pt-6">
					<Link
						href="/scan?choose=1"
						className="font-body text-label uppercase tracking-[0.15em] text-c58-subtle hover:text-c58-white"
					>
						Change event
					</Link>
					<form action={signOut}>
						<button
							type="submit"
							className="font-body text-label uppercase tracking-[0.15em] text-c58-subtle hover:text-c58-white"
						>
							Sign out
						</button>
					</form>
				</footer>
			</div>

			{feedback && <FeedbackFlash feedback={feedback} onDismiss={() => setFeedback(null)} />}
		</div>
	)
}
