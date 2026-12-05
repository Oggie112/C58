import Link from 'next/link'
import { formatEventDate } from '@/lib/dateFormat'
import { addDays, chooseDoorEvent, doorNight, type DoorEvent } from '@/lib/doorNight'
import { requireScanSession } from '@/lib/scanAuth'
import { getDoorEvents } from '@/sanity/fetch'
import { PUBLISHED_FETCH_OPTIONS } from '@/sanity/fetchOptions'
import { signOut } from './actions'
import DoorScanner from './DoorScanner'

// How far either side of tonight staff can pick an event from, for a night
// with none (or a date entered wrong in the Studio)
const PICKER_WINDOW_DAYS = 14

// The door scanner. Signed-in staff only. Opens on tonight's event (until
// 06:00, last night's); with none or several, or when asked, staff choose.
export default async function ScanPage({ searchParams }: PageProps<'/scan'>) {
	await requireScanSession()
	const { event: requestedEvent, choose } = await searchParams

	// Read after the session cookie, so only ever at request time
	const night = doorNight(new Date())
	const events = await getDoorEvents(
		addDays(night, -PICKER_WINDOW_DAYS),
		addDays(night, PICKER_WINDOW_DAYS),
		PUBLISHED_FETCH_OPTIONS,
	)
	const choice = chooseDoorEvent(events, night, {
		eventDetailsId: typeof requestedEvent === 'string' ? requestedEvent : undefined,
		choose: choose !== undefined,
	})

	if (choice.status === 'chosen') return <DoorScanner event={choice.event} />
	return <EventPicker events={choice.events} night={night} reason={choice.reason} />
}

const PICKER_INTROS = {
	none_tonight: 'There’s no event with tickets tonight. Choose one to scan for:',
	several_tonight: 'There’s more than one event tonight. Choose the one on this door:',
	asked: 'Choose the event on this door:',
} as const

function EventPicker({ events, night, reason }: { events: DoorEvent[]; night: string; reason: keyof typeof PICKER_INTROS }) {
	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">Staff</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					Door
				</h1>
				<p className="font-body text-body text-c58-subtle leading-[1.7] mb-8">{PICKER_INTROS[reason]}</p>

				{events.length === 0 ? (
					<p className="font-body text-body text-c58-subtle mb-12">
						No events with tickets in the two weeks either side of tonight.
					</p>
				) : (
					<ul className="space-y-3 mb-12">
						{events.map((event) => (
							<li key={event.eventDetailsId}>
								<Link
									href={`/scan?event=${encodeURIComponent(event.eventDetailsId)}`}
									className="flex justify-between gap-4 border border-c58-border px-5 py-4 hover:border-c58-ice-border transition-colors duration-200"
								>
									<span className="font-body text-body text-c58-white">{event.title}</span>
									<span className="font-body text-body text-c58-subtle shrink-0">
										{event.date === night ? 'Tonight' : formatEventDate(event.date)}
									</span>
								</Link>
							</li>
						))}
					</ul>
				)}

				<form action={signOut}>
					<button
						type="submit"
						className="font-body text-label uppercase tracking-[0.15em] text-c58-ice hover:text-c58-white transition-colors duration-200"
					>
						Sign out →
					</button>
				</form>
			</div>
		</article>
	)
}
