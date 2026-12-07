-- Door list (9DX.1): every paid ticket for one event, for printing as a
-- fallback if the scanners lose their connection. Run it in Supabase's SQL
-- editor, export the result to CSV, print one copy, shred it after the night
-- (it holds buyers' email addresses). See docs/door-staff.md.
--
-- Replace PASTE_EVENT_DETAILS_ID with the event's Event Details document ID
-- (in Studio: open it, then the "⋯" menu → Inspect → _id).
--
-- Cancelled tickets and unpaid or refunded orders are left out; tickets
-- already scanned are kept, marked with their time, so a list printed
-- after doors open shows who is already in.

select
	lower(o.email) as email,
	count(*) over (partition by lower(o.email)) as tickets,
	oi.tier_name as tier,
	t.ticket_code as code,
	case
		when t.status = 'used' then 'Used ' || to_char(t.scanned_at at time zone 'Europe/London', 'HH24:MI')
		else ''
	end as scanned,
	'' as "in"
from tickets t
join order_items oi on oi.id = t.order_item_id
join orders o on o.id = oi.order_id
where o.event_id = 'PASTE_EVENT_DETAILS_ID'
	and o.status = 'paid'
	and t.status <> 'voided'
order by lower(o.email), oi.tier_name, t.ticket_code;
