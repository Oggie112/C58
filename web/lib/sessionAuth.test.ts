import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { requireSession } from './sessionAuth'
import { ADMIN_SESSION, createSessionToken, DOOR_SESSION } from './sessionToken'

jest.mock('next/headers', () => ({ cookies: jest.fn() }))
jest.mock('next/navigation', () => ({
	redirect: jest.fn((path: string) => {
		throw new Error(`NEXT_REDIRECT ${path}`)
	}),
}))

const ADMIN = { code: 'Velvet Orchard Signal Tundra', secret: 'a'.repeat(32) }
const DOOR = { code: 'Copper Lantern Harbour', secret: 's'.repeat(32) }

function withCookies(jar: Record<string, string>) {
	jest.mocked(cookies).mockResolvedValue({ get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined) } as never)
}

describe('requireSession', () => {
	const env = process.env

	beforeEach(() => {
		process.env = {
			...env,
			ADMIN_CODE: ADMIN.code,
			ADMIN_SESSION_SECRET: ADMIN.secret,
			SCAN_STAFF_CODE: DOOR.code,
			SCAN_SESSION_SECRET: DOOR.secret,
		}
		jest.mocked(redirect).mockClear()
	})

	afterEach(() => {
		process.env = env
	})

	it('lets a signed-in admin in', async () => {
		withCookies({ c58_admin: createSessionToken(ADMIN_SESSION, ADMIN, Date.now()) })
		await expect(requireSession(ADMIN_SESSION)).resolves.toMatchObject({ role: 'admin' })
	})

	it('sends anyone without a session to the admin sign-in', async () => {
		withCookies({})
		await expect(requireSession(ADMIN_SESSION)).rejects.toThrow('NEXT_REDIRECT /admin/login')
	})

	it("doesn't accept a door session for admin, even copied into the admin cookie", async () => {
		const door = createSessionToken(DOOR_SESSION, DOOR, Date.now())
		withCookies({ c58_scan: door, c58_admin: door })
		await expect(requireSession(ADMIN_SESSION)).rejects.toThrow('NEXT_REDIRECT /admin/login')
		// The door itself still works
		await expect(requireSession(DOOR_SESSION)).resolves.toMatchObject({ role: 'staff' })
	})

	it('keeps admin closed when it isn’t configured, whatever the cookie', async () => {
		withCookies({ c58_admin: createSessionToken(ADMIN_SESSION, ADMIN, Date.now()) })
		delete process.env.ADMIN_SESSION_SECRET
		await expect(requireSession(ADMIN_SESSION)).rejects.toThrow('NEXT_REDIRECT /admin/login')
	})
})
