// How long a refund claim is left alone before a retry may take it over (the
// server may still be waiting on SumUp). Its own module so pages can use it
// without importing the database (lib/refundOrder.ts).
export const REFUND_RETRY_AFTER_MINUTES = 2
