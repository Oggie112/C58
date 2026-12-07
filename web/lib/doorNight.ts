import { londonDate } from './dateFormat'

// Which event the door scanner opens on (9UI.1). Events run into the early
// hours, so the "door night" is the UK calendar date until 06:00 the next
// morning: at 00:30 on Sunday it's still Saturday's event. Entry usually
// stops by midnight; 06:00 is a buffer.

export const DOOR_NIGHT_ENDS_HOUR = 6

export interface DoorEvent {
	eventDetailsId: string
	title: string
	date: string // YYYY-MM-DD
}

export type DoorEventChoice =
	| { status: 'chosen'; event: DoorEvent }
	| { status: 'choose'; reason: 'none_tonight' | 'several_tonight' | 'asked'; events: DoorEvent[] }

function londonHour(instant: Date): number {
	return Number(
		new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hourCycle: 'h23' }).format(instant),
	)
}

// Calendar arithmetic on YYYY-MM-DD strings, in UTC so no clock change can
// shift the day
export function addDays(isoDate: string, days: number): string {
	const [year, month, day] = isoDate.split('-').map(Number)
	return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

export function doorNight(now: Date): string {
	const today = londonDate(now)
	return londonHour(now) < DOOR_NIGHT_ENDS_HOUR ? addDays(today, -1) : today
}

// `requested` is the event staff picked (?event=), honoured if it's one of
// the nearby events. Otherwise the night's only event opens straight away;
// none or several, and staff choose. `events` is the nearby window, sorted.
export function chooseDoorEvent(
	events: DoorEvent[],
	night: string,
	requested: { eventDetailsId?: string; choose?: boolean },
): DoorEventChoice {
	if (requested.eventDetailsId) {
		const picked = events.find((event) => event.eventDetailsId === requested.eventDetailsId)
		if (picked) return { status: 'chosen', event: picked }
	}
	if (requested.choose) return { status: 'choose', reason: 'asked', events }

	const tonight = events.filter((event) => event.date === night)
	if (tonight.length === 1) return { status: 'chosen', event: tonight[0] }
	return { status: 'choose', reason: tonight.length === 0 ? 'none_tonight' : 'several_tonight', events }
}
