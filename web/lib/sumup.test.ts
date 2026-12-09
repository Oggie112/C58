import { createCheckoutSession, getCheckoutTransaction, getRefundedPence, refundTransaction } from './sumup'

describe('createCheckoutSession', () => {
	const originalEnv = process.env
	const fetchMock = jest.fn()

	beforeEach(() => {
		process.env = {
			...originalEnv,
			SUMUP_API_KEY: 'test-key',
			SUMUP_MERCHANT_CODE: 'MTEST',
			NEXT_PUBLIC_SITE_URL: 'https://www.c58.uk',
		}
		fetchMock.mockReset().mockResolvedValue({
			ok: true,
			json: async () => ({ id: 'checkout-1', status: 'PENDING', hosted_checkout_url: 'https://checkout.sumup.com/pay/c-1' }),
		})
		global.fetch = fetchMock
	})

	afterAll(() => {
		process.env = originalEnv
	})

	it('sends the order page as redirect_url and the webhook as return_url', async () => {
		await createCheckoutSession('order-1', 2500, 'C58 order order-1', 'https://www.c58.uk/orders/abc')

		const body = JSON.parse(fetchMock.mock.calls[0][1].body)
		expect(body.redirect_url).toBe('https://www.c58.uk/orders/abc')
		expect(body.return_url).toBe('https://www.c58.uk/api/webhooks/sumup')
		expect(body.checkout_reference).toBe('order-1')
		expect(body.amount).toBe(25)
	})
})

// Response shapes as the sandbox returned them on 2026-12-09
describe('refunds', () => {
	const originalEnv = process.env
	const fetchMock = jest.fn()

	function respond(status: number, body: unknown = {}) {
		fetchMock.mockResolvedValueOnce({
			ok: status >= 200 && status < 300,
			status,
			json: async () => body,
			text: async () => JSON.stringify(body),
		})
	}

	beforeEach(() => {
		process.env = { ...originalEnv, SUMUP_API_KEY: 'test-key', SUMUP_MERCHANT_CODE: 'MTEST' }
		fetchMock.mockReset()
		global.fetch = fetchMock
	})

	afterAll(() => {
		process.env = originalEnv
	})

	describe('getCheckoutTransaction', () => {
		it("returns the successful payment's id and its amount in pence", async () => {
			respond(200, {
				status: 'PAID',
				transactions: [
					{ id: 'txn-failed', status: 'FAILED', amount: 10.33 },
					{ id: 'txn-1', status: 'SUCCESSFUL', amount: 10.33 },
				],
			})

			expect(await getCheckoutTransaction('checkout-1')).toEqual({ id: 'txn-1', amountPence: 1033 })
			expect(fetchMock.mock.calls[0][0]).toBe('https://api.sumup.com/v0.1/checkouts/checkout-1')
			expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer test-key' })
		})

		it('returns null when nothing was paid', async () => {
			respond(200, { status: 'PENDING', transactions: [] })
			expect(await getCheckoutTransaction('checkout-1')).toBeNull()
		})

		it('throws when the lookup fails', async () => {
			respond(500)
			await expect(getCheckoutTransaction('checkout-1')).rejects.toThrow('500')
		})
	})

	describe('getRefundedPence', () => {
		it('adds up REFUND events that have not failed, ignoring payouts', async () => {
			respond(200, {
				status: 'SUCCESSFUL', // stays SUCCESSFUL after a refund
				events: [
					{ type: 'PAYOUT', status: 'SCHEDULED', amount: 0.97 },
					{ type: 'REFUND', status: 'REFUNDED', amount: 5 },
					{ type: 'REFUND', status: 'PENDING', amount: 3.5 },
					{ type: 'REFUND', status: 'FAILED', amount: 2 },
				],
			})

			expect(await getRefundedPence('txn-1')).toBe(850)
			expect(fetchMock.mock.calls[0][0]).toBe('https://api.sumup.com/v2.1/merchants/MTEST/transactions?id=txn-1')
		})

		it('is 0 when nothing has been refunded', async () => {
			respond(200, { status: 'SUCCESSFUL', events: [{ type: 'PAYOUT', status: 'SCHEDULED', amount: 0.97 }] })
			expect(await getRefundedPence('txn-1')).toBe(0)
		})
	})

	describe('refundTransaction', () => {
		it('refunds the whole payment: POST with no body', async () => {
			respond(201, { status: 'successful', amount: 100 })

			expect(await refundTransaction('txn-1')).toBe('accepted')
			const [url, init] = fetchMock.mock.calls[0]
			expect(url).toBe('https://api.sumup.com/v1.0/merchants/MTEST/payments/txn-1/refunds')
			expect(init.method).toBe('POST')
			expect(init.body).toBeUndefined()
		})

		it('reports a repeat as a conflict, another 4xx as refused', async () => {
			respond(409, { error_code: 'CONFLICT' })
			expect(await refundTransaction('txn-1')).toBe('conflict')

			respond(403)
			expect(await refundTransaction('txn-1')).toBe('refused')
		})

		it('throws on a server error, where the refund may have happened', async () => {
			respond(502)
			await expect(refundTransaction('txn-1')).rejects.toThrow('502')
		})
	})
})
