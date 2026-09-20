export type PaymentProvider = 'PAYOS' | 'MOCK';
export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'EXPIRED';

export interface Payment { id: string; bookingId: string; provider: PaymentProvider; status: PaymentStatus; amountMinor: number; currency: 'VND'; providerOrderCode: string; checkoutUrl?: string; qrPayload?: string; expiresAt: string; paidAt?: string; failureReason?: string; createdAt: string; updatedAt: string; }
export interface PaymentWebhook { eventId: string; orderCode: string; code: string; desc?: string; amount?: number; transactionId?: string; }
export interface WebhookEvent { provider: PaymentProvider; eventId: string; signatureValid: boolean; processed: boolean; processResult: 'APPLIED' | 'DUPLICATE' | 'IGNORED' | 'ERROR'; receivedAt: string; }
