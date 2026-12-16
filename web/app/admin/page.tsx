import { redirect } from 'next/navigation'

// Sign-in lands here (ADMIN_SESSION.path); the orders search is the admin
// area's front page. /admin/orders checks the session itself.
export default function AdminPage() {
	redirect('/admin/orders')
}
