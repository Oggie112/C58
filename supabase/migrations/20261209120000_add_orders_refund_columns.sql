-- Refunds (Milestone 10, 10API.1–10API.3). See lib/refundOrder.ts.
--
-- 'refunding' — claimed for a refund, SumUp not yet confirmed. The door and
--   every email job only accept 'paid', so its tickets are already refused.
--   An order stays here, rather than going back to 'paid', whenever SumUp
--   might have refunded it (a timeout, a 5xx): money back and valid tickets
--   must never happen together.
-- refund_started_at — when the claim was made; a retry may take over a claim
--   older than a couple of minutes (the server died mid-refund).
-- refunded_at — when the refund was confirmed and the tickets voided.
alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check
	check (status in ('pending', 'paid', 'failed', 'refunding', 'refunded'));

alter table orders
	add column refund_started_at timestamptz,
	add column refunded_at timestamptz;
