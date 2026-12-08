import { redirect } from 'next/navigation'
import { isSignInLimited, recordFailedSignIn } from '@/lib/rateLimit'
import { ADMIN_SESSION } from '@/lib/sessionToken'
import { signIn } from './actions'

const mockCookieSet = jest.fn()

jest.mock('next/headers', () => ({
	headers: jest.fn(async () => new Headers({ 'x-vercel-forwarded-for': '203.0.113.7' })),
	cookies: jest.fn(async () => ({ set: mockCookieSet })),
}))
// redirect() throws in Next to end the action; the mock does the same
jest.mock('next/navigation', () => ({
	redirect: jest.fn(() => {
		throw new Error('NEXT_REDIRECT')
	}),
}))
jest.mock('@/lib/rateLimit', () => ({
	isSignInLimited: jest.fn(),
	recordFailedSignIn: jest.fn(),
}))

const IDLE = { status: 'idle' } as const
const ADMIN_CODE = 'Velvet Orchard Signal Tundra'
const STAFF_CODE = 'Copper Lantern Harbour'

function form(code: string): FormData {
	const data = new FormData()
	data.set('code', code)
	return data
}

describe('admin signIn', () => {
	const env = process.env

	beforeEach(() => {
		process.env = {
			...env,
			ADMIN_CODE,
			ADMIN_SESSION_SECRET: 'a'.repeat(32),
			SCAN_STAFF_CODE: STAFF_CODE,
			SCAN_SESSION_SECRET: 's'.repeat(32),
		}
		mockCookieSet.mockReset()
		jest.mocked(redirect).mockClear()
		jest.mocked(isSignInLimited).mockReset().mockResolvedValue(false)
		jest.mocked(recordFailedSignIn).mockReset().mockResolvedValue()
		jest.spyOn(console, 'warn').mockImplementation(() => {})
		jest.spyOn(console, 'error').mockImplementation(() => {})
	})

	afterEach(() => {
		process.env = env
		jest.restoreAllMocks()
	})

	it('sets a 2-hour cookie sent only to /admin, and goes to /admin', async () => {
		await expect(signIn(IDLE, form('velvet orchard signal tundra'))).rejects.toThrow('NEXT_REDIRECT')

		expect(mockCookieSet).toHaveBeenCalledWith(
			'c58_admin',
			expect.any(String),
			expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/admin', maxAge: 2 * 60 * 60 }),
		)
		expect(redirect).toHaveBeenCalledWith('/admin')
	})

	it("doesn't open with the door staff code, and counts it against admin's limit", async () => {
		expect((await signIn(IDLE, form(STAFF_CODE))).status).toBe('wrong_code')
		expect(recordFailedSignIn).toHaveBeenCalledWith(ADMIN_SESSION, '203.0.113.7')
		expect(mockCookieSet).not.toHaveBeenCalled()
	})

	it('refuses a locked-out IP, checked against the admin limit', async () => {
		jest.mocked(isSignInLimited).mockResolvedValue(true)

		expect((await signIn(IDLE, form(ADMIN_CODE))).status).toBe('limited')
		expect(isSignInLimited).toHaveBeenCalledWith(ADMIN_SESSION, '203.0.113.7')
		expect(mockCookieSet).not.toHaveBeenCalled()
	})

	it('stays closed when the code is too short for admin', async () => {
		process.env.ADMIN_CODE = STAFF_CODE.slice(0, -2)

		expect(await signIn(IDLE, form(STAFF_CODE.slice(0, -2)))).toEqual({
			status: 'not_configured',
			message: "Admin isn't set up yet.",
		})
		expect(mockCookieSet).not.toHaveBeenCalled()
	})
})
