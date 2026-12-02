'use server'

import { redirect } from 'next/navigation'
import { endScanSession } from '@/lib/scanAuth'

export async function signOut(): Promise<void> {
	await endScanSession()
	redirect('/scan/login')
}
