'use server'

import { redirect } from 'next/navigation'
import { endAdminSession } from '@/lib/adminAuth'

// Admin server actions. Each calls requireAdminSession() itself before
// anything else: actions are public endpoints, whatever the page shows.

export async function signOut(): Promise<void> {
	await endAdminSession()
	redirect('/admin/login')
}
