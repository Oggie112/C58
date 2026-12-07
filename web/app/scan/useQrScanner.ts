'use client'

import { useEffect, useEffectEvent, useState, type RefObject } from 'react'
import { createQrDetector } from '@/lib/qrDetector'

// The door scanner's camera (9UI.1): the rear camera into the <video>, then
// a QR check about five times a second. Paused while a result is on screen,
// so the same code isn't read again behind it. The camera is released when
// the scanner unmounts. Needs a secure context: https, or localhost.

export type CameraState = 'starting' | 'scanning' | 'denied' | 'unavailable'

const DETECT_EVERY_MS = 200

export function useQrScanner(
	videoRef: RefObject<HTMLVideoElement | null>,
	onCode: (code: string) => void,
	paused: boolean,
): CameraState {
	const [state, setState] = useState<CameraState>('starting')
	// Effect events always see the latest props, without restarting the
	// camera when they change
	const handleCode = useEffectEvent(onCode)
	const isPaused = useEffectEvent(() => paused)

	useEffect(() => {
		let stopped = false
		let stream: MediaStream | null = null
		let timer: ReturnType<typeof setTimeout> | undefined

		async function start() {
			const video = videoRef.current
			if (!video || !navigator.mediaDevices?.getUserMedia) {
				setState('unavailable')
				return
			}
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
			} catch (error) {
				setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable')
				return
			}
			// Unmounted while the permission prompt was open
			if (stopped) {
				stream.getTracks().forEach((track) => track.stop())
				return
			}
			video.srcObject = stream
			await video.play().catch(() => {})

			let detector
			try {
				detector = await createQrDetector()
			} catch (error) {
				console.error('QR decoder failed to load', error)
				setState('unavailable')
				return
			}
			if (stopped) return
			setState('scanning')

			const tick = async () => {
				if (stopped) return
				if (!isPaused() && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
					try {
						const [code] = await detector.detect(video)
						if (code?.rawValue && !stopped) handleCode(code.rawValue)
					} catch {
						// A frame that can't be read; the next one will be
					}
				}
				timer = setTimeout(tick, DETECT_EVERY_MS)
			}
			void tick()
		}

		void start()
		return () => {
			stopped = true
			clearTimeout(timer)
			stream?.getTracks().forEach((track) => track.stop())
		}
	}, [videoRef])

	return state
}
