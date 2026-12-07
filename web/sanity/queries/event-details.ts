import { defineQuery } from 'next-sanity'

// Fetch all published event slugs (used for generateStaticParams).
export const ALL_EVENT_SLUGS_QUERY = defineQuery(/* groq */ `
	*[_type == "event" && defined(slug.current)] {
		"slug": slug.current
	}
`)

// Fetch a single event by slug, with its eventDetails (tiers, line-up, FAQ)
// joined via the back-reference — eventDetails.event -> event, not the other
// way round, so this looks it up rather than dereferencing a forward ref.
export const EVENT_BY_SLUG_QUERY = defineQuery(/* groq */ `
	*[_type == "event" && slug.current == $slug][0] {
		_id,
		_type,
		title,
		slug,
		date,
		time,
		doorsTime,
		endTime,
		location,
		venueAddress,
		cost,
		ticketUrl,
		image,
		description,
		"eventDetails": *[_type == "eventDetails" && references(^._id)][0] {
			_id,
			ticketingStatus,
			tiers[] {
				_key,
				name,
				price,
				capacity,
				releaseTrigger,
				saleStart,
				saleEnd,
				description
			},
			lineup[] {
				_key,
				entryType,
				"talent": talent-> {
					_id,
					name,
					slug,
					role,
					photo
				},
				guestName,
				guestRole,
				setTime
			},
			faq[] {
				_key,
				question,
				answer
			}
		}
	}
`)

// The event an eventDetails document belongs to, by the eventDetails _id —
// orders store eventDetails ids (that's where the tiers live), so the order
// page reaches the event through its forward `event` reference.
export const EVENT_BY_DETAILS_ID_QUERY = defineQuery(/* groq */ `
	*[_type == "eventDetails" && _id == $id][0].event-> {
		title,
		slug,
		date,
		time,
		location
	}
`)

// Fetch eventDetails directly by its own _id — used server-side by
// createOrder/reserveOrder, which only ever have eventDetailsId (not an
// event slug), so the slug-based join above doesn't fit. The tiers (name/
// price/releaseTrigger for the snapshot and previousSoldOut gating, plus
// saleStart/saleEnd for each tier's window), the ticketing status and the
// event's date — what lib/saleState.ts needs to enforce the sale state.
// Capacity itself comes from the Postgres mirror, never from this query.
export const EVENT_DETAILS_BY_ID_QUERY = defineQuery(/* groq */ `
	*[_type == "eventDetails" && _id == $id][0] {
		_id,
		ticketingStatus,
		"eventDate": event->date,
		tiers[] {
			_key,
			name,
			price,
			capacity,
			releaseTrigger,
			saleStart,
			saleEnd
		}
	}
`)

// Events the door scanner can open on (9UI.1): every eventDetails whose
// event falls between $from and $to (YYYY-MM-DD, compared as strings) —
// only events with eventDetails sell tickets through us. The _id is what
// orders store as event_id. Sorted in code (lib/doorNight.ts callers).
export const DOOR_EVENTS_QUERY = defineQuery(/* groq */ `
	*[_type == "eventDetails" && defined(event) && event->date >= $from && event->date <= $to] {
		"eventDetailsId": _id,
		"title": event->title,
		"date": event->date
	}
`)
