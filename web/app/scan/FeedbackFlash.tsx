'use client'

import { useEffect, useEffectEvent, useRef } from 'react'
import { describeFeedback, VIBRATION, type Feedback } from './scanFeedback'

// The full-screen result of a scan (9UI.2): green to admit, red to stop,
// amber when the server couldn't be reached. An admit clears itself so the
// next person can be scanned; a refusal stays until it's tapped, so staff
// read why before moving on.

const ADMIT_CLEARS_AFTER_MS = 1500

const TONE_CLASSES = {
	admit: 'bg-green-700 text-white',
	refuse: 'bg-red-700 text-white',
	offline: 'bg-amber-400 text-c58-black',
} as const

interface FeedbackFlashProps {
	feedback: Feedback
	onDismiss: () => void
}

export default function FeedbackFlash({ feedback, onDismiss }: FeedbackFlashProps) {
	const view = describeFeedback(feedback)
	const button = useRef<HTMLButtonElement>(null)

	const onShown = useEffectEvent(() => {
		navigator.vibrate?.(VIBRATION[view.tone])
		if (view.tone === 'admit') {
			const timer = setTimeout(onDismiss, ADMIT_CLEARS_AFTER_MS)
			return () => clearTimeout(timer)
		}
		// A refusal waits for a tap: focus the button so keyboard and
		// screen-reader users land on it too
		button.current?.focus()
	})

	// Each scan's feedback is a new object, so this runs once per result
	useEffect(() => onShown(), [feedback])

	return (
		<div
			className={`fixed inset-0 z-[60] flex ${TONE_CLASSES[view.tone]}`}
			role={view.tone === 'admit' ? 'status' : 'alert'}
		>
			<button
				ref={button}
				type="button"
				onClick={onDismiss}
				className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center"
			>
				<span aria-hidden="true" className="font-display font-bold text-[7rem] leading-none">
					{view.tone === 'admit' ? '✓' : view.tone === 'offline' ? '!' : '✕'}
				</span>
				<span className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em]">
					{view.heading}
				</span>
				<span className="font-body text-body max-w-[28rem]">{view.detail}</span>
				<span className="font-body text-label uppercase tracking-[0.15em] mt-6 opacity-80">
					{view.tone === 'admit' ? 'Tap for the next scan' : 'Tap to continue'}
				</span>
			</button>
		</div>
	)
}
