import { requireScanSession } from '@/lib/scanAuth'
import { signOut } from './actions'

// The door scanner. Signed-in staff only; the camera and email search
// arrive with 9UI.1–9UI.3.
export default async function ScanPage() {
	await requireScanSession()

	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">Staff</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					Door
				</h1>
				<p className="font-body text-body text-c58-subtle leading-[1.7] mb-12">
					You&apos;re signed in. Scanning isn&apos;t available yet.
				</p>
				<form action={signOut}>
					<button
						type="submit"
						className="font-body text-label uppercase tracking-[0.15em] text-c58-ice hover:text-c58-white transition-colors duration-200"
					>
						Sign out →
					</button>
				</form>
			</div>
		</article>
	)
}
