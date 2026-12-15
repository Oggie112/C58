import { requireAdminSession } from '@/lib/adminAuth'
import { signOut } from '../actions'
import OrderSearch from './OrderSearch'

// Find an order (10UI.1): by the exact email it was bought with, or one of
// its ticket codes. No list of every order.
export default async function AdminOrdersPage() {
	await requireAdminSession()

	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">Admin</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					Orders
				</h1>

				<OrderSearch />

				<form action={signOut} className="mt-16">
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
