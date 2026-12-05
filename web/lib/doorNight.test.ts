import { addDays, chooseDoorEvent, doorNight, type DoorEvent } from './doorNight'

describe('doorNight', () => {
	it('is today from 06:00 UK time', () => {
		expect(doorNight(new Date('2026-12-05T06:00:00Z'))).toBe('2026-12-05')
		expect(doorNight(new Date('2026-12-05T23:59:00Z'))).toBe('2026-12-05')
	})

	it("is still last night until 06:00 — a 00:30 scan is Saturday's event", () => {
		expect(doorNight(new Date('2026-12-06T00:30:00Z'))).toBe('2026-12-05')
		expect(doorNight(new Date('2026-12-06T05:59:00Z'))).toBe('2026-12-05')
	})

	it('uses UK time in summer, not UTC', () => {
		// 05:30 UTC is 06:30 BST: a new night has started
		expect(doorNight(new Date('2026-07-04T05:30:00Z'))).toBe('2026-07-04')
		// 23:30 UTC is 00:30 BST the next day: still the 4th's night
		expect(doorNight(new Date('2026-07-04T23:30:00Z'))).toBe('2026-07-04')
	})

	it('rolls back across a month and a year', () => {
		expect(doorNight(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12-31')
	})
})

describe('addDays', () => {
	it('crosses months, years and the clock change without slipping a day', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
		expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
		expect(addDays('2026-12-05', -14)).toBe('2026-11-21')
	})
})

describe('chooseDoorEvent', () => {
	const saturday: DoorEvent = { eventDetailsId: 'sat', title: 'Saturday Session', date: '2026-12-05' }
	const friday: DoorEvent = { eventDetailsId: 'fri', title: 'Friday Social', date: '2026-12-04' }
	const secondSaturday: DoorEvent = { eventDetailsId: 'sat-2', title: 'Late Room', date: '2026-12-05' }

	it("opens on the night's only event", () => {
		expect(chooseDoorEvent([friday, saturday], '2026-12-05', {})).toEqual({ status: 'chosen', event: saturday })
	})

	it('asks when there is no event tonight, or several', () => {
		expect(chooseDoorEvent([friday], '2026-12-05', {})).toEqual({
			status: 'choose',
			reason: 'none_tonight',
			events: [friday],
		})
		expect(chooseDoorEvent([saturday, secondSaturday], '2026-12-05', {})).toMatchObject({
			status: 'choose',
			reason: 'several_tonight',
		})
	})

	it('opens on the event staff picked, if it is one of the nearby events', () => {
		expect(chooseDoorEvent([friday, saturday], '2026-12-05', { eventDetailsId: 'fri' })).toEqual({
			status: 'chosen',
			event: friday,
		})
		// Unknown: falls back to tonight's
		expect(chooseDoorEvent([friday, saturday], '2026-12-05', { eventDetailsId: 'nope' })).toEqual({
			status: 'chosen',
			event: saturday,
		})
	})

	it('shows the list when staff ask to change event', () => {
		expect(chooseDoorEvent([saturday], '2026-12-05', { choose: true })).toMatchObject({ status: 'choose', reason: 'asked' })
	})
})
