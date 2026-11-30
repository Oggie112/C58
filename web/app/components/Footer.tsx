import Link from 'next/link'
import { cacheLife } from 'next/cache'
import { getSiteSettings } from '@/sanity/fetch'
import { getDynamicFetchOptions } from '@/sanity/fetchOptions'

// Reading the clock during a prerender is an error under Cache Components
// unless it's inside a cache scope with a lifetime.
async function getCurrentYear(): Promise<number> {
	'use cache'
	cacheLife('days')
	return new Date().getFullYear()
}

export default async function Footer() {
	const settings = await getSiteSettings(await getDynamicFetchOptions())
	const socialLinks = settings?.socialLinks ?? []
	const privacyPolicyHref = settings?.privacyPolicySlug ? `/${settings.privacyPolicySlug}` : null
	const year = await getCurrentYear()

	return (
		<footer className="border-t border-c58-border px-4 md:px-6 py-6">
			<div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
				<span className="font-body text-micro text-c58-subtle uppercase tracking-[0.15em]">
					© {year} Courtyard 58
				</span>

				{socialLinks.length > 0 && (
					<nav className="flex gap-6" aria-label="Social links">
						{socialLinks.map((link) => (
							<a
								key={link.platform}
								href={link.url}
								target="_blank"
								rel="noopener noreferrer"
								className="font-body text-micro text-c58-subtle uppercase tracking-[0.15em] hover:text-c58-ice transition-colors duration-200"
							>
								{link.platform} →
							</a>
						))}
					</nav>
				)}

				<div className="flex gap-6">
					{/* Lost confirmation emails (8UI.3) */}
					<Link
						href="/orders"
						className="font-body text-micro text-c58-subtle uppercase tracking-[0.15em] hover:text-c58-ice transition-colors duration-200"
					>
						Resend tickets
					</Link>
					{privacyPolicyHref && (
						<a
							href={privacyPolicyHref}
							className="font-body text-micro text-c58-subtle uppercase tracking-[0.15em] hover:text-c58-ice transition-colors duration-200"
						>
							Privacy Policy
						</a>
					)}
				</div>
			</div>
		</footer>
	)
}
