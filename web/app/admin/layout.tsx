import type { Metadata } from 'next'

// Admin area (Milestone 10): orders and refunds, for the 2–3 people with
// the admin code. Kept out of search results; the sitemap never lists it.
export const metadata: Metadata = {
	title: 'Admin',
	robots: { index: false, follow: false },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
	return children
}
