import type { Metadata } from 'next'

// Staff-only door scanner (Milestone 9). Kept out of search results; the
// sitemap never lists it.
export const metadata: Metadata = {
	title: 'Door',
	robots: { index: false, follow: false },
}

export default function ScanLayout({ children }: { children: React.ReactNode }) {
	return children
}
