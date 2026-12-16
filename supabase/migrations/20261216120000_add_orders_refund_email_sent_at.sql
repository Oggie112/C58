-- When the refund email was sent via Brevo (Milestone 10, 10API.5). Doubles
-- as the send's atomic claim (lib/sendRefundEmail.ts), as
-- confirmation_sent_at does for confirmations: set before sending, reset to
-- null if the send fails. Null on a refunded order means "not yet sent", and
-- the hourly retry picks it up.
alter table orders add column refund_email_sent_at timestamptz;

-- Orders refunded before this column existed were never emailed. Mark them as
-- handled so the first hourly retry after deploy doesn't email old refunds.
update orders set refund_email_sent_at = refunded_at where status = 'refunded';
