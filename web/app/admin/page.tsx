import { requireAdminSession } from '@/lib/adminAuth'
import { signOut } from './actions'

// Placeholder until the orders search (10UI.1): proves the sign-in, and
// that the area is closed without it
export default async function AdminPage() {
	await requireAdminSession()

	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">Admin</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					Orders
				</h1>
				<p className="font-body text-body text-c58-subtle mb-10">
					Signed in. Finding orders and refunds come next. Your session lasts 2 hours.
				</p>
				<form action={signOut}>
					<button
						type="submit"
						className="font-body text-label uppercase tracking-[0.15em] text-c58-subtle hover:text-c58-white"
					>
						Sign out
					</button>
				</form>
			</div>
		</article>
	)
}
