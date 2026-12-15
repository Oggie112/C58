// A ticket code as people type it, and the shape of a real one
// (generateTicketCode). No database here, so the door and the admin search
// can both use it. Typed codes are uppercased first, so a code read out
// and typed in lowercase still matches.

export const TICKET_CODE_PATTERN = /^C58-[0-9A-F]{16}$/

export function normaliseTicketCode(code: string): string {
	return code.trim().toUpperCase()
}
