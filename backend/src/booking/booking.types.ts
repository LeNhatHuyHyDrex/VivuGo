export type BookingStatus = 'PENDING_PAYMENT' | 'PAID' | 'CONFIRMED' | 'COMPLETED' | 'EXPIRED' | 'PAYMENT_FAILED' | 'CANCEL_REQUESTED' | 'CANCELLED';
export type BookingActorType = 'USER' | 'SYSTEM' | 'PARTNER' | 'ADMIN' | 'WEBHOOK';

export interface BookingMoney { amountMinor: number; currency: 'VND'; formatted: string; }
export interface AvailabilityDay { stayDate: string; roomTypeId: string; totalUnits: number; bookedUnits: number; heldUnits: number; availableUnits: number; price: BookingMoney; status: 'OPEN' | 'CLOSED' | 'STOP_SELL'; }
export interface AvailabilityResponse { roomTypeId: string; checkIn: string; checkOut: string; nights: number; roomsRequested: number; days: AvailabilityDay[]; available: boolean; subtotal: BookingMoney; generatedAt: string; }
export interface InventoryHold { id: string; bookingId?: string; roomTypeId: string; stayDate: string; units: number; expiresAt: string; releasedAt?: string; createdAt: string; }
export interface BookingStatusEvent { id: string; bookingId: string; fromStatus?: BookingStatus; toStatus: BookingStatus; actorType: BookingActorType; actorId?: string; reason?: string; occurredAt: string; }
export interface Booking { id: string; bookingCode: string; userId: string; accommodationId: string; accommodationName?: string; accommodationSlug?: string; roomTypeId: string; status: BookingStatus; checkInDate: string; checkOutDate: string; nights: number; adults: number; children: number; roomsCount: number; currency: 'VND'; subtotalMinor: number; taxMinor: number; feeMinor: number; discountMinor: number; totalMinor: number; guestName: string; guestEmail: string; specialRequest?: string; pricingSnapshot: AvailabilityResponse; expiresAt: string; confirmedAt?: string; completedAt?: string; cancelledAt?: string; cancelReason?: string; createdAt: string; updatedAt: string;
  /** True when it was settled on the demo checkout: no money moved. */
  demoPayment?: boolean; }
export interface CreateBookingInput { userId: string; accommodationId: string; roomTypeId: string; checkIn: string; checkOut: string; adults: number; children: number; roomsCount: number; guestName: string; guestEmail: string; specialRequest?: string; }
