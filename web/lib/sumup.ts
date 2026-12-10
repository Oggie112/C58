import { CHECKOUT_VALID_MINUTES } from './reservationWindow'

const SUMUP_API_BASE = 'https://api.sumup.com'

export interface CheckoutSession {
	id: string
	hostedCheckoutUrl: string
}

export type CheckoutStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED'

interface SumUpCheckoutResponse {
	id: string
	status: CheckoutStatus
	hosted_checkout_url?: string
}

function authHeaders() {
	const apiKey = process.env.SUMUP_API_KEY
	if (!apiKey) throw new Error('SUMUP_API_KEY is not set')
	return { Authorization: `Bearer ${apiKey}` }
}

export async function createCheckoutSession(
	orderId: string,
	amountPence: number,
	description: string,
	redirectUrl: string,
): Promise<CheckoutSession> {
	const merchantCode = process.env.SUMUP_MERCHANT_CODE
	if (!merchantCode) throw new Error('SUMUP_MERCHANT_CODE is not set')

	const validUntil = new Date(Date.now() + CHECKOUT_VALID_MINUTES * 60 * 1000)

	const response = await fetch(`${SUMUP_API_BASE}/v0.1/checkouts`, {
		method: 'POST',
		headers: {
			...authHeaders(),
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			checkout_reference: orderId,
			// SumUp takes pounds as a decimal, not pence — toFixed(2) then
			// reparse avoids float noise (e.g. 1033/100) surviving into JSON.
			amount: Number((amountPence / 100).toFixed(2)),
			currency: 'GBP',
			merchant_code: merchantCode,
			description,
			hosted_checkout: { enabled: true },
			return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/api/webhooks/sumup`,
			// Sandbox-verified: hosted checkout doesn't redirect here
			// automatically — it adds a "Back to merchant website" button to
			// SumUp's success page — and appends no query parameters, so the
			// URL must already identify the order itself.
			redirect_url: redirectUrl,
			valid_until: validUntil.toISOString(),
		}),
	})

	if (!response.ok) {
		throw new Error(`SumUp checkout creation failed: ${response.status} ${await response.text()}`)
	}

	const body = (await response.json()) as SumUpCheckoutResponse
	if (!body.hosted_checkout_url) {
		throw new Error('SumUp response missing hosted_checkout_url')
	}

	return { id: body.id, hostedCheckoutUrl: body.hosted_checkout_url }
}

export async function getCheckoutStatus(checkoutId: string): Promise<CheckoutStatus> {
	const response = await fetch(`${SUMUP_API_BASE}/v0.1/checkouts/${checkoutId}`, {
		headers: authHeaders(),
	})

	if (!response.ok) {
		throw new Error(`SumUp checkout lookup failed: ${response.status} ${await response.text()}`)
	}

	const body = (await response.json()) as SumUpCheckoutResponse
	return body.status
}

// Refunds (Milestone 10). Proved against the sandbox on 2026-12-09:
// - refunds take the transaction id, found on the checkout
// - an empty body refunds the whole payment; a repeat gets 409 CONFLICT
// - a refunded transaction's own status stays SUCCESSFUL — the refund only
//   shows up as a REFUND entry in its events
// Amounts on checkouts and transactions are pounds as decimals.

export interface PaidTransaction {
	id: string
	amountPence: number
}

interface SumUpCheckoutWithTransactions {
	transactions?: { id: string; status: string; amount: number }[]
}

interface SumUpTransactionResponse {
	events?: { type: string; status: string; amount: number }[]
}

function poundsToPence(amount: number): number {
	return Math.round(amount * 100)
}

function merchantCode(): string {
	const code = process.env.SUMUP_MERCHANT_CODE
	if (!code) throw new Error('SUMUP_MERCHANT_CODE is not set')
	return code
}

// The checkout's successful payment, or null if it has none.
export async function getCheckoutTransaction(checkoutId: string): Promise<PaidTransaction | null> {
	const response = await fetch(`${SUMUP_API_BASE}/v0.1/checkouts/${checkoutId}`, {
		headers: authHeaders(),
	})

	if (!response.ok) {
		throw new Error(`SumUp checkout lookup failed: ${response.status} ${await response.text()}`)
	}

	const body = (await response.json()) as SumUpCheckoutWithTransactions
	const paid = body.transactions?.find((transaction) => transaction.status === 'SUCCESSFUL')
	return paid ? { id: paid.id, amountPence: poundsToPence(paid.amount) } : null
}

// How much of the transaction has been refunded so far, in pence. Counts
// every REFUND event that hasn't failed — a refund still processing is money
// on its way back, and treating it as not refunded could revert the order to
// paid with its tickets valid.
export async function getRefundedPence(transactionId: string): Promise<number> {
	const response = await fetch(
		`${SUMUP_API_BASE}/v2.1/merchants/${merchantCode()}/transactions?id=${encodeURIComponent(transactionId)}`,
		{ headers: authHeaders() },
	)

	if (!response.ok) {
		throw new Error(`SumUp transaction lookup failed: ${response.status} ${await response.text()}`)
	}

	const body = (await response.json()) as SumUpTransactionResponse
	return (body.events ?? [])
		.filter((event) => event.type === 'REFUND' && event.status !== 'FAILED')
		.reduce((total, event) => total + poundsToPence(event.amount), 0)
}

// 'accepted' — SumUp took the refund. 'conflict' — it says this was already
// done (or is underway); re-read before trusting either way. 'refused' — any
// other 4xx: nothing happened. Throws on a 5xx or a network failure, where
// the refund may or may not have gone through.
export type RefundAttempt = 'accepted' | 'conflict' | 'refused'

export async function refundTransaction(transactionId: string): Promise<RefundAttempt> {
	const response = await fetch(
		`${SUMUP_API_BASE}/v1.0/merchants/${merchantCode()}/payments/${encodeURIComponent(transactionId)}/refunds`,
		// No amount: the whole payment, never a figure from anywhere else
		{ method: 'POST', headers: authHeaders() },
	)

	if (response.ok) return 'accepted'
	if (response.status === 409) return 'conflict'
	if (response.status >= 400 && response.status < 500) return 'refused'
	throw new Error(`SumUp refund failed: ${response.status} ${await response.text()}`)
}
