import type { AdminOrderStatus } from '@/lib/adminOrders'

export const ORDER_STATUS_LABELS: Record<AdminOrderStatus, string> = {
	paid: 'Paid',
	refunding: 'Refund in progress',
	refunded: 'Refunded',
}
