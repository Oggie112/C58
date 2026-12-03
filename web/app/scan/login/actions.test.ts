import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { isScanLoginLimited, recordFailedScanLogin } from '@/lib/rateLimit'
import { SCAN_SESSION_COOKIE } from '@/lib/scanSession'
import { signIn } from './actions'

const mockCookieSet = jest.fn()

jest.mock('next/headers', () => ({
	headers: jest.fn(async () => new Headers({ 'x-vercel-forwarded-for': '203.0.113.7' })),
	cookies: jest.fn(async () => ({ set: mockCookieSet })),
}))
// redirect() throws in Next to end the action; the mock does the same, so
// nothing after it runs
jest.mock('next/navigation', () => ({
	redirect: jest.fn(() => {
		throw new Error('NEXT_REDIRECT')
	}),
}))
jest.mock('@/lib/rateLimit', () => ({
	isScanLoginLimited: jest.fn(),
	recordFailedScanLogin: jest.fn(),
}))

const IDLE = { status: 'idle' } as const
const STAFF_CODE = 'Copper Lantern Harbour'

function form(code: string): FormData {
	const data = new FormData()
	data.set('code', code)
	return data
}

describe('signIn', () => {
	const env = process.env

	beforeEach(() => {
		process.env = { ...env, SCAN_STAFF_CODE: STAFF_CODE, SCAN_SESSION_SECRET: 's'.repeat(32) }
		mockCookieSet.mockReset()
		jest.mocked(cookies).mockClear()
		jest.mocked(redirect).mockClear()
		jest.mocked(isScanLoginLimited).mockReset().mockResolvedValue(false)
		jest.mocked(recordFailedScanLogin).mockReset().mockResolvedValue()
		jest.spyOn(console, 'warn').mockImplementation(() => {})
		jest.spyOn(console, 'error').mockImplementation(() => {})
	})

	afterEach(() => {
		process.env = env
		jest.restoreAllMocks()
	})

	it('sets a scanner-only session cookie and goes to the scanner', async () => {
		await expect(signIn(IDLE, form('copper lantern harbour'))).rejects.toThrow('NEXT_REDIRECT')

		expect(mockCookieSet).toHaveBeenCalledWith(
			SCAN_SESSION_COOKIE,
			expect.any(String),
			expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/scan', maxAge: 12 * 60 * 60 }),
		)
		expect(redirect).toHaveBeenCalledWith('/scan')
		expect(recordFailedScanLogin).not.toHaveBeenCalled()
	})

	it('counts a wrong code against the IP and sets no cookie', async () => {
		expect(await signIn(IDLE, form('wrong code entirely'))).toEqual({
			status: 'wrong_code',
			message: "That code isn't right.",
		})
		expect(recordFailedScanLogin).toHaveBeenCalledWith('203.0.113.7')
		expect(mockCookieSet).not.toHaveBeenCalled()
	})

	it('treats a missing code as wrong', async () => {
		expect((await signIn(IDLE, new FormData())).status).toBe('wrong_code')
		expect(recordFailedScanLogin).toHaveBeenCalled()
	})

	it('refuses a locked-out IP even the right code, without checking it', async () => {
		jest.mocked(isScanLoginLimited).mockResolvedValue(true)

		expect(await signIn(IDLE, form(STAFF_CODE))).toEqual({
			status: 'limited',
			message: 'Too many wrong codes. Try again in 10 minutes.',
		})
		expect(mockCookieSet).not.toHaveBeenCalled()
		expect(recordFailedScanLogin).not.toHaveBeenCalled()
	})

	it('stays closed when the code is not configured', async () => {
		delete process.env.SCAN_STAFF_CODE

		expect((await signIn(IDLE, form(STAFF_CODE))).status).toBe('not_configured')
		expect(isScanLoginLimited).not.toHaveBeenCalled()
		expect(mockCookieSet).not.toHaveBeenCalled()
	})
})
